"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Maximize, WifiOff } from "lucide-react";
import type { ArenaFeed, ArenaHeartbeat } from "@/lib/arena/types";
import { LogoMark } from "@/components/brand/logo";
import { Slide } from "./slides";

const TOKEN_KEY = "matflow.arena.token";
const FEED_INTERVAL = 60_000;
const HEARTBEAT_INTERVAL = 5_000;

type Phase = { kind: "boot" } | { kind: "retry" } | { kind: "pairing"; code: string; secret: string; qr: string; expiresAt: number } | { kind: "playing" };

async function post<T>(url: string, token?: string | null, body?: unknown): Promise<{ status: number; data?: T }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  return { status: res.status, data: res.ok ? ((await res.json()) as T) : undefined };
}

export function ArenaPlayer() {
  const [phase, setPhase] = useState<Phase>({ kind: "boot" });
  const [feed, setFeed] = useState<ArenaFeed | null>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [offline, setOffline] = useState(false);
  const [identify, setIdentify] = useState(false);
  const [effects, setEffects] = useState(true);
  const tokenRef = useRef<string | null>(null);
  const seqRef = useRef<number | null>(null);
  const slideCount = feed?.slides.length ?? 0;

  const startPairing = useCallback(async () => {
    const res = await post<{ code: string; secret: string; expiresAt: string }>("/api/arena/pair");
    if (!res.data) {
      setOffline(true);
      setPhase({ kind: "retry" });
      return;
    }
    setOffline(false);
    const connectUrl = `${window.location.origin}/arena/connect?code=${res.data.code}`;
    const qr = await QRCode.toDataURL(connectUrl, { width: 480, margin: 1, color: { dark: "#0e1016", light: "#ffffff" } });
    setPhase({ kind: "pairing", code: res.data.code, secret: res.data.secret, qr, expiresAt: Date.parse(res.data.expiresAt) });
  }, []);

  const loadFeed = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return;
    try {
      const res = await post<ArenaFeed>("/api/arena/feed", token);
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        tokenRef.current = null;
        setFeed(null);
        setPhase({ kind: "boot" });
        startPairing();
        return;
      }
      if (res.data) {
        setFeed(res.data);
        setEffects(res.data.display.effects);
        setOffline(false);
      }
    } catch {
      setOffline(true); // keep showing the last feed; retry on next tick
    }
  }, [startPairing]);

  // Boot: reuse a stored device token or start pairing.
  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    const run = setTimeout(() => {
      if (stored) {
        tokenRef.current = stored;
        setPhase({ kind: "playing" });
        loadFeed();
      } else {
        startPairing();
      }
    }, 0);
    return () => clearTimeout(run);
  }, [loadFeed, startPairing]);

  // Pairing service unreachable: retry in 15s.
  useEffect(() => {
    if (phase.kind !== "retry") return;
    const id = setTimeout(startPairing, 15_000);
    return () => clearTimeout(id);
  }, [phase.kind, startPairing]);

  // Pairing poll.
  useEffect(() => {
    if (phase.kind !== "pairing") return;
    const id = setInterval(async () => {
      if (Date.now() > phase.expiresAt) {
        startPairing();
        return;
      }
      const res = await post<{ status: string }>("/api/arena/pair/status", null, { code: phase.code, secret: phase.secret }).catch(() => null);
      if (res?.data?.status === "paired") {
        localStorage.setItem(TOKEN_KEY, phase.secret);
        tokenRef.current = phase.secret;
        setPhase({ kind: "playing" });
        loadFeed();
      } else if (res?.data?.status === "expired" || res?.data?.status === "invalid") {
        startPairing();
      }
    }, 3000);
    return () => clearInterval(id);
  }, [phase, loadFeed, startPairing]);

  // Feed refresh + heartbeat (remote control).
  useEffect(() => {
    if (phase.kind !== "playing") return;
    const feedTimer = setInterval(loadFeed, FEED_INTERVAL);
    const hbTimer = setInterval(async () => {
      try {
        const res = await post<ArenaHeartbeat>("/api/arena/heartbeat", tokenRef.current);
        if (res.status === 401) return loadFeed();
        if (!res.data) return setOffline(true);
        setOffline(false);
        setEffects(res.data.effects);
        const { commandSeq, command } = res.data;
        if (seqRef.current === null) {
          seqRef.current = commandSeq; // ignore commands issued before this boot
          return;
        }
        if (commandSeq > seqRef.current && command) {
          seqRef.current = commandSeq;
          if (command.type === "next") setIndex((i) => i + 1);
          if (command.type === "previous") setIndex((i) => i - 1);
          if (command.type === "pause") setPaused(true);
          if (command.type === "resume") setPaused(false);
          if (command.type === "reload") loadFeed();
          if (command.type === "goto" && typeof command.index === "number") setIndex(command.index);
          if (command.type === "identify") {
            setIdentify(true);
            setTimeout(() => setIdentify(false), 6000);
          }
        }
      } catch {
        setOffline(true);
      }
    }, HEARTBEAT_INTERVAL);
    return () => {
      clearInterval(feedTimer);
      clearInterval(hbTimer);
    };
  }, [phase.kind, loadFeed]);

  // Slide rotation.
  const current = slideCount ? ((index % slideCount) + slideCount) % slideCount : 0;
  const slide = feed?.slides[current];
  useEffect(() => {
    if (!slide || paused) return;
    const id = setTimeout(() => setIndex((i) => i + 1), slide.duration * 1000);
    return () => clearTimeout(id);
  }, [slide, paused, index]);

  // Keep the screen awake where supported.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const acquire = () => nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    acquire();
    const onVisible = () => document.visibilityState === "visible" && acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, []);

  const fullscreen = () => document.documentElement.requestFullscreen?.().catch(() => {});

  return (
    <div className="dark fixed inset-0 overflow-hidden bg-[#050608] text-white select-none" style={{ colorScheme: "dark", ["--academy-primary" as string]: feed?.academy.primary ?? "#3355ff", ["--academy-accent" as string]: feed?.academy.accent ?? "#f2b33d" }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-70" style={{ background: "radial-gradient(70% 60% at 15% 0%, color-mix(in oklab, var(--academy-primary) 40%, transparent), transparent 70%), radial-gradient(50% 50% at 100% 100%, color-mix(in oklab, var(--academy-accent) 18%, transparent), transparent 70%)" }} />

      {(phase.kind === "boot" || phase.kind === "retry") && (
        <div className="flex h-full items-center justify-center"><LogoMark size={96} className="animate-pulse" /></div>
      )}

      {phase.kind === "pairing" && (
        <div className="relative flex h-full flex-col items-center justify-center gap-10 p-10 text-center">
          <div className="flex items-center gap-4"><LogoMark size={64} /><span className="font-display text-5xl font-bold tracking-[0.1em]">MATFLOW ARENA</span></div>
          <div className="flex flex-col items-center gap-10 lg:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={phase.qr} alt="QR Code para conectar" className="size-72 rounded-3xl bg-white p-3" />
            <div className="text-left">
              <p className="text-2xl text-white/70">Conecte este telão à sua academia</p>
              <p className="mt-6 text-lg text-white/60">1. Escaneie o QR Code com o celular de um gestor, ou</p>
              <p className="text-lg text-white/60">2. Abra <strong className="text-white">MATFLOW → Arena</strong> e digite o código:</p>
              <p className="mt-6 font-mono text-8xl font-bold tracking-[0.25em] text-gold-400">{phase.code}</p>
              <p className="mt-4 text-sm text-white/40">O código expira em 10 minutos e é renovado automaticamente.</p>
            </div>
          </div>
        </div>
      )}

      {phase.kind === "playing" && (
        <>
          {feed && slide ? (
            <div key={`${slide.id}-${index}`} className="absolute inset-0 animate-[arena-in_0.9s_cubic-bezier(0.2,0.8,0.2,1)_both]">
              <Slide slide={slide} effects={effects} />
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
              {feed?.academy.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={feed.academy.logoUrl} alt="" className="size-40 rounded-3xl object-cover" />
              ) : (
                <LogoMark size={120} />
              )}
              <p className="font-display text-6xl font-bold">{feed?.academy.name ?? "MATFLOW Arena"}</p>
              {feed && <p className="text-xl text-white/50">Nenhum conteúdo na playlist no momento.</p>}
            </div>
          )}

          <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-8">
            <div className="flex items-center gap-4">
              {feed?.academy.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={feed.academy.logoUrl} alt="" className="size-14 rounded-2xl object-cover" />
              ) : (
                <LogoMark size={48} />
              )}
              <span className="font-display text-3xl font-bold tracking-wide">{feed?.academy.name}</span>
            </div>
            <Clock />
          </header>

          {slideCount > 1 && (
            <div className="absolute inset-x-0 bottom-6 flex justify-center gap-2">
              {feed!.slides.map((s, i) => (
                <span key={s.id} className={`h-1.5 rounded-full transition-all ${i === current ? "w-10 bg-white" : "w-3 bg-white/25"}`} />
              ))}
            </div>
          )}

          {identify && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 animate-fade">
              <p className="font-display text-8xl font-bold text-gold-400">{feed?.display.name}</p>
            </div>
          )}
          {paused && <div className="absolute top-8 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-4 py-1 text-sm">Pausado</div>}
        </>
      )}

      {offline && (
        <div className="absolute right-6 bottom-6 flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm text-white/70">
          <WifiOff className="size-4" /> Reconectando…
        </div>
      )}
      <button onClick={fullscreen} className="absolute bottom-6 left-6 rounded-full bg-white/5 p-3 text-white/40 transition hover:text-white" aria-label="Tela cheia">
        <Maximize className="size-5" />
      </button>
      <style>{`@keyframes arena-in{from{opacity:0;transform:scale(1.02)}to{opacity:1;transform:scale(1)}}`}</style>
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (!now) return null;
  return <span className="font-display text-4xl font-bold tabular-nums text-white/80">{now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>;
}
