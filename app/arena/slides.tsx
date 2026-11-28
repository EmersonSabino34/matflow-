"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CalendarDays, MapPin, Megaphone, QrCode } from "lucide-react";
import type { ArenaSlide } from "@/lib/arena/types";
import { Belt } from "@/components/belt";
import { initials } from "@/lib/utils";

export function Slide({ slide, effects }: { slide: ArenaSlide; effects: boolean }) {
  switch (slide.kind) {
    case "welcome":
      return (
        <Stage>
          {slide.data.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={slide.data.coverUrl} alt="" className="absolute inset-0 size-full object-cover opacity-35" />
          )}
          <div className="relative text-center">
            <p className="text-2xl tracking-[0.3em] text-white/60 uppercase">Bem-vindos</p>
            <h1 className="mt-4 font-display text-[9rem] leading-none font-extrabold tracking-wide">{slide.data.title}</h1>
            {slide.data.message && <p className="mx-auto mt-8 max-w-4xl text-3xl text-white/75">{slide.data.message}</p>}
          </div>
        </Stage>
      );

    case "announcement":
      return (
        <Stage>
          <div className="max-w-5xl text-center">
            <Megaphone className="mx-auto size-20 text-gold-400" />
            <h1 className="mt-8 font-display text-8xl font-bold">{slide.data.title}</h1>
            {slide.data.body && <p className="mt-8 text-4xl leading-snug whitespace-pre-line text-white/80">{slide.data.body}</p>}
          </div>
        </Stage>
      );

    case "schedule_today":
      return (
        <Stage align="top">
          <Title icon={<CalendarDays className="size-12" />} eyebrow={slide.data.dateLabel}>Aulas de hoje</Title>
          <div className="mt-12 grid w-full max-w-6xl gap-4">
            {slide.data.sessions.slice(0, 7).map((s, i) => (
              <div key={i} className={`flex items-center gap-8 rounded-3xl bg-white/6 px-8 py-5 ${s.status === "cancelled" ? "opacity-40" : ""}`}>
                <span className="h-14 w-2 rounded-full" style={{ background: s.color }} />
                <span className="w-80 font-display text-5xl font-bold tabular-nums">{s.time}</span>
                <span className="flex-1 text-4xl font-semibold">{s.name}</span>
                <span className="text-2xl text-white/60">{s.status === "cancelled" ? "Cancelada" : s.instructor}</span>
              </div>
            ))}
          </div>
        </Stage>
      );

    case "birthdays":
      return (
        <Stage>
          {effects && <Confetti />}
          <Title eyebrow="Parabéns!">Aniversariantes 🎂</Title>
          <div className="mt-14 flex max-w-7xl flex-wrap justify-center gap-10">
            {slide.data.people.slice(0, 8).map((p, i) => (
              <Person key={i} name={p.name} photo={p.photoUrl} caption={p.dateLabel} highlight={p.isToday} />
            ))}
          </div>
        </Stage>
      );

    case "recent_graduations":
      return (
        <Stage>
          {effects && <Confetti />}
          <Title eyebrow="Evolução">Novas graduações</Title>
          <div className="mt-14 grid max-w-7xl grid-cols-2 gap-6 xl:grid-cols-4">
            {slide.data.items.slice(0, 8).map((g, i) => (
              <div key={i} className="flex flex-col items-center gap-4 rounded-3xl bg-white/6 p-6 text-center">
                <Avatar name={g.name} photo={g.photoUrl} size={120} />
                <div className="font-display text-3xl font-bold">{g.name}</div>
                <Belt rank={{ name: g.rank, color_primary: g.colors.primary, color_secondary: g.colors.secondary, bar_color: g.colors.bar }} degree={g.degree} size="lg" tone="dark" />
                <div className="text-xl text-white/70">{g.rank}{g.degree ? ` · ${g.degree}º grau` : ""}</div>
                <div className="text-base text-white/40">{g.modality} · {g.dateLabel}</div>
              </div>
            ))}
          </div>
        </Stage>
      );

    case "events":
      return (
        <Stage align="top">
          <Title eyebrow="Agenda da academia">Próximos eventos</Title>
          <div className="mt-12 grid w-full max-w-6xl gap-5">
            {slide.data.items.map((e, i) => (
              <div key={i} className="rounded-3xl bg-white/6 px-10 py-7">
                <div className="text-xl tracking-widest text-gold-400 uppercase">{e.type}</div>
                <div className="mt-1 font-display text-6xl font-bold">{e.title}</div>
                <div className="mt-3 flex gap-10 text-2xl text-white/65">
                  <span className="inline-flex items-center gap-3"><CalendarDays className="size-7" />{e.dateLabel}</span>
                  {e.location && <span className="inline-flex items-center gap-3"><MapPin className="size-7" />{e.location}</span>}
                </div>
              </div>
            ))}
          </div>
        </Stage>
      );

    case "community_photos":
      return (
        <Stage>
          <div className={`grid size-full gap-3 p-24 pt-36 ${slide.data.photos.length > 1 ? "grid-cols-2 lg:grid-cols-3" : "grid-cols-1"}`}>
            {slide.data.photos.slice(0, 6).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt="" className="size-full rounded-3xl object-cover" />
            ))}
          </div>
        </Stage>
      );

    case "checkin_qr":
      return <CheckinSlide url={slide.data.url} />;
  }
}

function CheckinSlide({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { width: 900, margin: 1, color: { dark: "#0e1016", light: "#ffffff" } }).then(setSrc);
  }, [url]);
  return (
    <Stage>
      <div className="flex items-center gap-20">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt="QR Code de check-in" className="size-[28rem] rounded-[2.5rem] bg-white p-5" />}
        <div className="max-w-xl">
          <QrCode className="size-16 text-gold-400" />
          <h1 className="mt-6 font-display text-8xl font-bold">Check-in</h1>
          <p className="mt-6 text-3xl leading-snug text-white/75">Aponte a câmera do celular para registrar sua presença no treino.</p>
          <p className="mt-6 text-xl text-white/45">O código muda automaticamente.</p>
        </div>
      </div>
    </Stage>
  );
}

function Stage({ children, align = "center" }: { children: React.ReactNode; align?: "center" | "top" }) {
  return <div className={`relative flex size-full flex-col items-center px-16 ${align === "top" ? "pt-36" : "justify-center"}`}>{children}</div>;
}

function Title({ children, eyebrow, icon }: { children: React.ReactNode; eyebrow?: string; icon?: React.ReactNode }) {
  return (
    <div className="relative text-center">
      {eyebrow && <p className="flex items-center justify-center gap-3 text-2xl tracking-[0.25em] text-gold-400 uppercase">{icon}{eyebrow}</p>}
      <h1 className="mt-3 font-display text-8xl font-extrabold tracking-wide">{children}</h1>
    </div>
  );
}

function Avatar({ name, photo, size }: { name: string; photo: string | null; size: number }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" className="rounded-full object-cover ring-4 ring-white/20" style={{ width: size, height: size }} />
  ) : (
    <span className="flex items-center justify-center rounded-full bg-gradient-to-br from-flow-400 to-flow-700 font-display font-bold" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(name)}
    </span>
  );
}

function Person({ name, photo, caption, highlight }: { name: string; photo: string | null; caption: string; highlight: boolean }) {
  return (
    <div className={`flex w-64 flex-col items-center gap-4 rounded-3xl p-6 text-center ${highlight ? "bg-gold-400/15 ring-2 ring-gold-400" : "bg-white/6"}`}>
      <Avatar name={name} photo={photo} size={150} />
      <div className="font-display text-4xl font-bold">{name}</div>
      <div className={`text-2xl ${highlight ? "text-gold-300" : "text-white/60"}`}>{caption}</div>
    </div>
  );
}

/** Lightweight CSS confetti (disabled when the display's effects are off). */
function Confetti() {
  const colors = ["#F2B33D", "#3355FF", "#FF5A36", "#16A36A", "#FFFFFF"];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 70 }).map((_, i) => (
        <span
          key={i}
          className="absolute top-[-5%] block"
          style={{
            left: `${(i * 37) % 100}%`,
            width: 8 + (i % 4) * 3,
            height: 14 + (i % 3) * 4,
            background: colors[i % colors.length],
            borderRadius: i % 5 === 0 ? "50%" : 2,
            animation: `confetti-fall ${5 + (i % 7)}s linear ${(i % 10) * 0.4}s infinite`,
            opacity: 0.85,
          }}
        />
      ))}
      <style>{`@keyframes confetti-fall{0%{transform:translateY(0) rotate(0)}100%{transform:translateY(115vh) rotate(720deg)}}`}</style>
    </div>
  );
}
