# Arquitetura do MATFLOW

## Visão geral

```
Navegador / PWA ──► Next.js (Server Components + Server Actions) ──► Supabase (Postgres + RLS, Auth, Storage)
TV (MATFLOW Arena) ──► /api/arena/* (token do dispositivo) ──► RPCs restritas ao service role
Stripe ──► /api/webhooks/stripe (assinatura verificada, idempotente)
Agendador ──► /api/cron/daily (CRON_SECRET)
```

O princípio central: **a segurança mora no banco**. O Next.js usa, por padrão, o cliente Supabase do próprio usuário
(`lib/supabase/server.ts`), de modo que toda leitura e escrita passa pela Row Level Security. O cliente com service role
(`lib/supabase/admin.ts`) só é usado em três lugares que se autorizam por outro meio: endpoints do telão (token do
dispositivo), webhook do Stripe (assinatura) e cron (segredo).

## Multi-tenant

- Cada academia é um tenant (`academies`). Toda tabela de domínio tem `academy_id`.
- `memberships(academy_id, user_id, roles[])` — papéis acumuláveis: `owner`, `admin`, `instructor`, `student`, `guardian`.
- Funções auxiliares `SECURITY DEFINER` usadas nas políticas: `is_member`, `is_staff` (owner/admin/instructor),
  `is_manager` (owner/admin), `can_view_student` (equipe, o próprio aluno ou responsável ligado), `can_act_for_student`.
- Academia suspensa: invisível para todos, exceto proprietários (que precisam acessar a assinatura).
- Triggers de escopo (`assert_same_academy`) impedem referências cruzadas (ex.: matricular aluno da academia A numa turma da B).
- Campos sensíveis protegidos por triggers “guard” (ex.: só convites ligam uma conta a um aluno; usuários não mudam `status` ou `slug` da academia).

Os testes `tests/integration/*` provam o isolamento com usuários reais contra o Postgres local, e um teste de schema
garante que **toda tabela pública tem RLS ativa** e que o papel `anon` só executa as funções explicitamente liberadas.

### Privilégios de funções

O Supabase concede `EXECUTE` em funções novas para `anon`/`authenticated` por padrão. As migrações revogam tudo e
concedem explicitamente (ver final de `20261127000500_arena_storage_billing.sql`). **Ao criar uma nova função, inclua o
`revoke`/`grant` correspondente** — o teste `anon can execute only the explicitly allowed functions` falha se esquecer.

## Fluxos sensíveis implementados como RPCs

| RPC | Por quê no banco |
| --- | --- |
| `create_academy` | cria academia, segredo de check-in, proprietário, unidade, teste e playlist de forma atômica, com limite anti-abuso |
| `create_invitation` / `accept_invitation` | token guardado como hash; aceite exige o e-mail convidado; liga conta ↔ aluno/responsável |
| `checkin_with_token` | verifica assinatura HMAC, janela de tempo, associação e aula aberta; evita duplicidade |
| `register_for_event` / `cancel_event_registration` | trava a linha do evento: nunca excede vagas; promove a lista de espera |
| `cancel_session` / `reschedule_session` / `close_session` | notificam alunos, mantêm histórico, faltas nunca em aula cancelada |
| `arena_*` | pareamento e autenticação do telão (apenas service role) |
| `academy_dashboard`, `student_stats`, `graduation_readiness`, `academy_birthdays` | números calculados de registros reais, com checagem de permissão e de autorizações |

## Check-in por QR

Token: `v1.<a|s>.<uuid>.<janela>.<assinatura>`

- `a` = academia inteira, `s` = aula específica; janela = `floor(epoch/30)` (0 = QR fixo impresso).
- Assinatura = HMAC-SHA256 com uma chave aleatória por academia (`academy_secrets`, inacessível por RLS).
- Válido por ~2,5 min (janelas atual e 4 anteriores). QR fixo pode ser desativado por academia.
- O aluno precisa estar autenticado e ser membro; responsáveis podem registrar os filhos.
- Com QR da academia, o sistema escolhe a aula em que o aluno está matriculado; se houver várias, pergunta.

## MATFLOW Arena

1. A TV abre `/arena` → `POST /api/arena/pair` devolve um código de 6 caracteres e um segredo (guardado só no navegador da TV).
2. Um gestor digita o código (ou escaneia o QR exibido) → `arena_claim_pairing` cria o display com o hash do segredo.
3. A TV usa o segredo como token: `POST /api/arena/feed` (a cada 60 s) e `POST /api/arena/heartbeat` (a cada 5 s, traz comandos do controle remoto).
4. O feed é montado com o service role, **sempre filtrado pela academia do display** e pelas autorizações:
   `arena_display` para aparecer, `image` para foto. Fotos da comunidade só com aprovação da equipe.
5. Revogar o display corta o acesso na próxima chamada; a TV volta para a tela de código.

Os endpoints do dispositivo têm rate limiting em memória (`lib/rate-limit.ts`). Em produção com várias instâncias,
troque por um armazenamento compartilhado (ex.: Upstash Redis) mantendo a mesma interface.

## Assinatura SaaS

- `saas_plans` (catálogo editável em `/admin/plans`) com `features[]` e `limits{}`.
- `academy_subscriptions` por academia. `academy_features(academy)` devolve os recursos ativos (teste válido, ativo ou pagamento pendente).
- A interface esconde módulos fora do plano (`FeatureGate`) e o banco aplica limites críticos (`max_students`, telões no pareamento).
- Stripe: Checkout cria a assinatura com `metadata.academy_id`; o webhook sincroniza o status. Cada evento é registrado em
  `billing_events` e reprocessamentos são ignorados (idempotência testada).

## Padrões do Next.js 16 usados

- **Cache Components** ativado: páginas autenticadas ficam atrás de `<Suspense>` (via `loading.tsx` em cada rota), o shell
  é estático e o conteúdo é transmitido por streaming. `createClient()` chama `connection()` porque dados autenticados são
  sempre por requisição.
- Dados públicos (preços) usam `"use cache"` + `cacheLife("hours")`.
- `proxy.ts` (antigo middleware) renova a sessão do Supabase e redireciona visitantes anônimos.
- Server Actions retornam `ActionState` (`lib/actions.ts`); erros de banco viram mensagens amigáveis (`dbErrorMessage`).
- Formulários de Server Components usam `<ActionForm>` com filhos JSX simples; `<Field>` lê os erros via contexto
  (funções não podem ser passadas de Server para Client Components).
- Constantes compartilhadas entre servidor e cliente ficam em módulos sem `"use client"` (`lib/domain/*`).

## Como adicionar um módulo (checklist)

1. Migração nova em `supabase/migrations/` (nunca edite migrações já aplicadas em produção): tabelas com `academy_id`,
   `enable row level security`, políticas usando os helpers, triggers de escopo, `revoke/grant` das funções.
2. `npm run db:reset && npm run db:types`.
3. Testes de integração: isolamento entre academias, papéis que podem e não podem, casos de borda.
4. Server Actions com Zod + `requireStaff/requireManager` + cliente do usuário (RLS).
5. Página com `loading.tsx`, `FeatureGate` se for recurso de plano, item no `lib/nav.ts`.
6. `npm run typecheck && npm run lint && npm test && npm run test:e2e`.
