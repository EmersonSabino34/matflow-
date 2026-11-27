# MATFLOW

Plataforma SaaS para academias de artes marciais (Jiu-Jitsu primeiro; preparada para judô, karatê, taekwondo, MMA, muay thai e outras):
gestão de alunos e turmas, presença por QR Code, graduação, passaporte esportivo, comunidade privada, eventos, aniversários
e o telão **MATFLOW Arena** — com isolamento real de dados entre academias.

> Estado atual: **Fase 1 (MVP funcional) implementada e testada.** Veja [docs/ROADMAP.md](docs/ROADMAP.md) para o que está pronto e o que falta.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Web | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript |
| UI | Tailwind CSS v4, design system próprio (`components/ui`), ícones Lucide |
| Dados | Supabase: PostgreSQL 17, Auth, Storage, Row Level Security |
| Validação | Zod no servidor (todas as Server Actions) + constraints/RPCs no Postgres |
| Pagamentos SaaS | Stripe (Checkout, Customer Portal, webhooks idempotentes) |
| E-mail | Resend (opcional) |
| Testes | Vitest (unit + integração contra Postgres real), Playwright (E2E no navegador) |

Sem Prisma: o schema vive em migrações SQL versionadas (`supabase/migrations`), porque a segurança (RLS, RPCs, triggers) é definida no próprio banco.

## Início rápido (desenvolvimento local)

Pré-requisitos: Node.js 20.9+ (testado em 24), Docker Desktop em execução.

```bash
npm install
npx supabase start            # sobe Postgres, Auth, Storage locais (Docker)
npx supabase db reset         # aplica todas as migrações
cp .env.example .env.local    # preencha com os valores de `npx supabase status`
npm run dev                   # http://127.0.0.1:3000
```

Opcional:

```bash
npm run seed:demo                         # academia [DEMO] com dados fictícios identificados
npm run admin:grant -- voce@exemplo.com   # torna uma conta superadmin (/admin)
```

E-mails locais (confirmação, recuperação de senha) ficam em http://127.0.0.1:54324 (Mailpit).
O Supabase Studio local está em http://127.0.0.1:54323.

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` / `build` / `start` | Servidor de desenvolvimento / build de produção / servir build |
| `npm run typecheck` | Gera tipos de rota do Next e roda `tsc` |
| `npm run lint` | ESLint (inclui regras de pureza do React) |
| `npm test` | Todos os testes Vitest (unit + integração) |
| `npm run test:unit` | Testes unitários (sem banco) |
| `npm run test:integration` | Testes contra o Supabase local: isolamento entre academias, permissões, check-in, eventos, Arena, storage, webhooks |
| `npm run test:e2e` | Jornada completa no navegador (Playwright) |
| `npm run smoke` | Smoke test HTTP de todas as rotas + fluxos do telão e cron (app rodando) |
| `npm run db:reset` / `db:types` | Recria o banco local / regenera `lib/supabase/database.types.ts` |

## O que a Fase 1 entrega

- **Contas e onboarding**: cadastro, login, recuperação de senha, criação da academia com país/fuso/moeda/idioma e modelo de graduação; guia “Primeiros passos” calculado a partir dos dados reais.
- **Multi-tenant e papéis**: proprietário, administrador, professor, aluno e responsável (uma pessoa pode ter vários papéis). Convites por link/e-mail ligados ao perfil do aluno.
- **Alunos**: adultos e crianças, responsáveis (um responsável gerencia vários filhos), contato de emergência, foto, autorizações RGPD/LGPD com histórico, observações privadas da equipe, exclusão com remoção de fotos.
- **MATFLOW Passport**: faixa e graus atuais, histórico de graduações, total de aulas, aulas no mês/ano, sequência de semanas, horas de treino, frequência de 90 dias — tudo calculado de registros reais.
- **Turmas e agenda**: horários recorrentes (geração idempotente respeitando horário de verão), aulas especiais, cancelamento e reagendamento com notificação aos alunos, visão semanal e mensal.
- **Presença**: QR da aula e QR da academia (códigos assinados que mudam a cada 30 s), QR fixo para impressão (opcional), chamada do professor, faltas justificadas, histórico de correções, aula cancelada nunca conta como falta.
- **Graduação**: sistemas de faixas por modalidade (BJJ adulto e infantil, judô, karatê, taekwondo, níveis), requisitos configuráveis, lista indicativa de quem cumpre os requisitos — o registro é sempre uma decisão explícita do professor.
- **Comunidade privada**: mural com fotos, reações, comentários, publicações só para a equipe, moderação e aprovação de fotos para o telão.
- **Eventos**: inscrições com limite de vagas, lista de espera com promoção automática e notificação, presença no evento.
- **Aniversários**: lista e notificação diária para a equipe; outros membros só veem quem autorizou.
- **MATFLOW Arena (telão básico)**: pareamento por código/QR, playlist configurável (boas-vindas, aulas do dia, aniversariantes, graduações, eventos, avisos, fotos aprovadas, QR de check-in), controle remoto, reconexão automática, efeitos desativáveis e respeito total às autorizações.
- **Assinatura SaaS**: planos Social/Academy/Pro configuráveis no painel superadmin, período de teste, limites por plano, bloqueio de recursos por plano, Checkout e Portal do Stripe.
- **Superadmin**: métricas agregadas da plataforma, academias, suspensão/reativação com motivo auditado, edição de planos.

## Estrutura

```
app/                    Rotas (App Router)
  (auth)/               login, cadastro, recuperação de senha
  a/[slug]/             área da academia (painel, alunos, turmas, agenda, chamada, graduação, mural, eventos, arena…)
  arena/                telão (TV) e conexão por QR
  c/[token]/            check-in por QR
  invite/[token]/       aceite de convite
  admin/                painel superadmin
  api/                  arena (dispositivo), webhooks Stripe, cron
components/             design system e componentes de domínio
lib/
  auth/dal.ts           camada de acesso: sessão, contexto da academia, papéis
  supabase/             clientes (usuário via RLS, anônimo, service role restrito)
  domain/               regras de domínio (faixas, sessões/fuso, passaporte, convites…)
  arena/ billing/ integrations/
supabase/migrations/    schema, RLS, RPCs e triggers (fonte da verdade de segurança)
tests/                  unit, integration (Postgres real), e2e (Playwright)
scripts/                smoke test, dados demo, superadmin
docs/                   arquitetura, configuração, segurança, roadmap
```

## Documentação

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md) — multi-tenant, RLS, papéis, check-in, Arena, padrões do Next 16, como adicionar módulos
- [docs/CONFIGURACAO.md](docs/CONFIGURACAO.md) — variáveis de ambiente, Supabase em produção, Stripe, e-mail, cron, deploy
- [docs/SEGURANCA-E-PRIVACIDADE.md](docs/SEGURANCA-E-PRIVACIDADE.md) — controles implementados e pendentes (RGPD/LGPD, menores)
- [docs/ROADMAP.md](docs/ROADMAP.md) — fases, status e próximos passos

## Integrações que dependem de credenciais

| Integração | Sem credenciais | Para ativar |
| --- | --- | --- |
| Stripe (assinatura MATFLOW) | Página de assinatura explica que pagamentos não estão configurados; academias seguem no teste | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` e IDs de preço em `/admin/plans` |
| Resend (e-mail de convites) | O link do convite é exibido para copiar e enviar | `RESEND_API_KEY`, `EMAIL_FROM` |
| E-mails de autenticação | Supabase envia com o SMTP padrão (limitado) | SMTP próprio no painel do Supabase |
| Cron diário | — | `CRON_SECRET` + agendador (Vercel Cron já configurado em `vercel.json`) |

Nenhuma integração é simulada: quando falta configuração, a interface diz isso claramente.
