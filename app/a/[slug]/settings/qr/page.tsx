import type { Metadata } from "next";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import QRCode from "qrcode";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { brandingUrl } from "@/lib/storage";
import { Logo } from "@/components/brand/logo";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "QR da academia" };

export default async function QrPosterPage({ params }: PageProps<"/a/[slug]/settings/qr">) {
  const { slug } = await params;
  const ctx = await requireManager(slug);
  const settings = (ctx.academy.settings ?? {}) as Record<string, unknown>;
  if (settings.static_qr_enabled === false) {
    return <p className="text-sm text-muted">O QR fixo está desativado nas configurações. Use o QR rotativo do telão ou da aula.</p>;
  }
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("issue_checkin_token", { p_kind: "a", p_ref: ctx.academy.id, p_static: true });
  if (error || !token) throw new Error("Não foi possível gerar o QR");
  const svg = await QRCode.toString(`${publicEnv.NEXT_PUBLIC_APP_URL}/c/${token}`, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const logo = brandingUrl(ctx.academy.logo_path);

  return (
    <div>
      <div className="print:hidden"><SectionTabs tabs={sectionTabs(ctx, "settings")} active={`/a/${slug}/settings/qr`} /></div>
    <div className="mx-auto max-w-xl">
      <div className="mb-4 flex justify-end print:hidden"><PrintButton /></div>
      <div className="rounded-3xl border border-line bg-white p-10 text-center text-ink-950 print:border-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo ? <img src={logo} alt="" className="mx-auto size-20 rounded-2xl object-cover" /> : <Logo className="justify-center" />}
        <h1 className="mt-4 font-display text-4xl font-bold tracking-wide">{ctx.academy.name}</h1>
        <p className="mt-1 text-lg">Check-in do treino</p>
        <div className="mx-auto mt-6 w-72" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-6 text-sm text-ink-500">Aponte a câmera do celular, entre na sua conta e confirme a presença.</p>
        <p className="mt-1 text-xs text-ink-400">Funciona apenas durante o horário das aulas.</p>
      </div>
    </div>
    </div>
  );
}
