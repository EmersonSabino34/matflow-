import type { Metadata } from "next";
import {
  Award, CalendarCheck2, Cake, LockKeyhole, MessagesSquare, QrCode, ShieldCheck, Sparkles, Trophy, Tv, Users,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { Belt } from "@/components/belt";

export const metadata: Metadata = {
  title: "MATFLOW — o centro digital da sua academia",
  description: "Gestão, presença, graduações, comunidade e o telão que celebra cada conquista. Para academias de Jiu-Jitsu, judô, karatê, MMA e mais.",
};

const FEATURES = [
  { icon: Users, title: "Alunos e famílias", text: "Cadastro completo de adultos e crianças, responsáveis com acesso a vários filhos, autorizações RGPD/LGPD com histórico." },
  { icon: CalendarCheck2, title: "Turmas e agenda", text: "Horários recorrentes, aulas especiais, cancelamentos e reagendamentos com aviso automático aos alunos." },
  { icon: QrCode, title: "Check-in por QR", text: "Código que muda a cada 30 segundos no telão ou na aula. Sem duplicidade, sem falta em aula cancelada." },
  { icon: Award, title: "Graduação configurável", text: "Faixas, graus e requisitos por modalidade. O sistema indica quem está pronto — quem decide é o professor." },
  { icon: Trophy, title: "MATFLOW Passport", text: "Perfil esportivo com faixa, graus, histórico, total de aulas, sequência de semanas e horas de treino reais." },
  { icon: MessagesSquare, title: "Comunidade privada", text: "Mural com fotos, comentários e reações. Só membros veem. A equipe modera e aprova o que vai para o telão." },
  { icon: Cake, title: "Aniversários", text: "Lembretes para a equipe e celebração no telão — apenas para quem autorizou aparecer." },
  { icon: LockKeyhole, title: "Isolamento real de dados", text: "Cada academia isolada no banco de dados com Row Level Security, testado automaticamente." },
];

export default function Landing() {
  return (
    <div className="bg-ink-950 text-white">
      <SiteHeader />
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(60% 50% at 20% 0%, rgb(51 85 255 / 0.35), transparent 70%), radial-gradient(40% 40% at 90% 30%, rgb(242 179 61 / 0.14), transparent 70%)" }} />
        <div className="relative mx-auto max-w-6xl px-5 pt-20 pb-24 sm:pt-28">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-ink-300">
            <Sparkles className="size-3.5 text-gold-400" /> Jiu-Jitsu · Judô · Karatê · Taekwondo · MMA · Muay Thai
          </p>
          <h1 className="mt-6 max-w-4xl font-display text-6xl leading-[0.95] font-extrabold tracking-wide sm:text-8xl">
            O centro digital da sua <span className="text-flow-400">academia</span>.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-ink-300">
            Turmas, presença, graduações, comunidade e um telão que transforma conquistas em celebração. Tudo em um só lugar, seguro e pronto para Portugal, Brasil e o mundo.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/signup" size="lg">Começar teste gratuito</ButtonLink>
            <ButtonLink href="/pricing" size="lg" variant="secondary" className="border-white/15 bg-white/5 text-white hover:bg-white/10">Ver planos</ButtonLink>
          </div>
          <div className="mt-16 flex flex-wrap items-center gap-4 text-ink-400">
            {[["#F4F4F2"], ["#1F4FBF"], ["#6A2C91"], ["#6B3E26"], ["#141414", "#C8102E"]].map(([c, bar], i) => (
              <Belt key={i} rank={{ name: "Faixa", color_primary: c, bar_color: bar ?? "#111111" }} degree={i % 5} size="lg" />
            ))}
          </div>
        </div>
      </section>

      <section id="recursos" className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-display text-5xl font-bold tracking-wide">Feito para o tatame, não para planilhas.</h2>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-white/8 bg-white/[0.03] p-5">
              <Icon className="size-6 text-flow-400" />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-ink-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="arena" className="border-y border-white/5 bg-gradient-to-b from-ink-900 to-ink-950">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 lg:grid-cols-2">
          <div>
            <Tv className="size-10 text-gold-400" />
            <h2 className="mt-4 font-display text-5xl font-bold tracking-wide">MATFLOW Arena</h2>
            <p className="mt-4 text-ink-300">
              Qualquer TV com navegador vira o telão da academia. Conecte com um código de 6 caracteres e controle pelo celular: aulas do dia, aniversariantes, novas graduações, eventos, avisos e o QR de check-in.
            </p>
            <ul className="mt-6 space-y-2 text-sm text-ink-300">
              <li className="flex gap-2"><ShieldCheck className="size-4 text-success" /> Só exibe quem autorizou — fotos só com autorização de imagem.</li>
              <li className="flex gap-2"><ShieldCheck className="size-4 text-success" /> Nunca mostra faltas, derrotas ou dados pessoais.</li>
              <li className="flex gap-2"><ShieldCheck className="size-4 text-success" /> Reconecta sozinho se a internet cair.</li>
            </ul>
          </div>
          <div className="aspect-video rounded-3xl border border-white/10 bg-[#050608] p-8 shadow-2xl">
            <p className="text-sm tracking-[0.3em] text-gold-400 uppercase">Evolução</p>
            <p className="mt-2 font-display text-5xl font-extrabold">Novas graduações</p>
            <div className="mt-8 flex gap-4">
              {[["#1F4FBF", 0], ["#6A2C91", 2], ["#F4C430", 1]].map(([c, d], i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-3 rounded-2xl bg-white/6 p-4">
                  <span className="size-14 rounded-full bg-gradient-to-br from-flow-400 to-flow-700" />
                  <Belt rank={{ name: "Faixa", color_primary: c as string, bar_color: "#111111" }} degree={d as number} size="sm" />
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-xs text-ink-500">Ilustração do layout do telão</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-display text-4xl font-bold tracking-wide">O que vem a seguir</h2>
        <p className="mt-2 text-ink-400">Roteiro público do produto. Nada aqui é vendido antes de existir.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["Fase 2 · Financeiro e crescimento", "Mensalidades, cobranças (cartão, SEPA, MB WAY, Pix), CRM, aulas experimentais e importação de alunos."],
            ["Fase 3 · Experiência premium", "Graduation Show com sorteio surpresa, Hall of Champions, Mês Perfeito, recompensas e MATFLOW Heroes (avatares IA)."],
            ["Fase 4 · Escala internacional", "Multiunidade avançado, idiomas, moedas e integrações regionais."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-white/8 p-5">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1.5 text-sm text-ink-400">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-14 rounded-3xl bg-flow-600 p-10 text-center">
          <h2 className="font-display text-5xl font-bold tracking-wide">Sua academia no MATFLOW hoje.</h2>
          <p className="mt-2 text-flow-100">Teste gratuito com todos os recursos do plano Pro. Sem cartão.</p>
          <ButtonLink href="/signup" size="lg" variant="gold" className="mt-6">Criar minha academia</ButtonLink>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
