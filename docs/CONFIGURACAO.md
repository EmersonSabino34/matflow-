# Configuração e deploy

## Variáveis de ambiente

Modelo completo em [`.env.example`](../.env.example).

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | sim | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | chave pública (publishable/anon) |
| `SUPABASE_SECRET_KEY` | sim | chave secreta (service role). Só no servidor: telão, webhooks, cron, scripts |
| `NEXT_PUBLIC_APP_URL` | sim | URL pública do app (links de e-mail, QR Codes, retorno do Stripe) |
| `CRON_SECRET` | produção | protege `/api/cron/daily` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | para cobrar a assinatura | Stripe |
| `RESEND_API_KEY`, `EMAIL_FROM` | opcional | e-mail de convites |
| `SUPABASE_DB_URL` | só testes | conexão direta usada pelos testes de schema |

## Supabase em produção

1. Crie o projeto (região UE para academias europeias, por RGPD).
2. Aplique as migrações: `npx supabase link --project-ref <ref>` e `npx supabase db push`.
3. **Authentication → URL Configuration**: Site URL = `NEXT_PUBLIC_APP_URL`; Redirect URLs: `https://<dominio>/auth/confirm`.
4. **Authentication → Providers → Email**: ative “Confirm email”; senha mínima 8 caracteres (o app já exige 8).
5. **Authentication → SMTP**: configure um SMTP próprio (o SMTP padrão do Supabase tem limite baixo de envios).
6. **Templates de e-mail**: o link de confirmação/recuperação deve apontar para `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=...&next=...`
   ou usar o fluxo PKCE padrão (ambos são aceitos por `/auth/confirm`).
7. Backups: ative Point-in-Time Recovery (planos pagos) — ver [SEGURANCA-E-PRIVACIDADE.md](SEGURANCA-E-PRIVACIDADE.md).
8. Crie o primeiro superadmin: `npm run admin:grant -- voce@empresa.com` (com as variáveis de produção carregadas).

## Stripe (assinatura das academias)

1. Crie 3 produtos (Social, Academy, Pro), cada um com preço mensal e anual recorrente.
2. Em `/admin/plans`, cole os IDs `price_…` e ajuste preços exibidos, dias de teste, recursos e limites.
3. Webhook: endpoint `https://<dominio>/api/webhooks/stripe`, eventos:
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`.
   Copie o segredo para `STRIPE_WEBHOOK_SECRET`.
4. Ative o **Customer Portal** (troca de plano, cancelamento, faturas).
5. Teste local: `stripe listen --forward-to 127.0.0.1:3000/api/webhooks/stripe`.

Os preços iniciais do catálogo (29/59/99 EUR) são valores de partida para validação comercial — ajuste antes do lançamento.

## Cron diário

`vercel.json` agenda `/api/cron/daily` às 04:00 UTC (Vercel envia `Authorization: Bearer $CRON_SECRET`).
Fora da Vercel, use qualquer agendador:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<dominio>/api/cron/daily
```

O job é idempotente: gera aulas dos próximos 21 dias e notifica a equipe sobre aniversários do dia (uma vez por dia).

## Deploy (Vercel recomendado)

1. Importe o repositório, defina as variáveis de ambiente de produção.
2. Build: `npm run build` (Turbopack). Node 20.9+.
3. Rate limiting do telão é em memória: com várias instâncias, troque `lib/rate-limit.ts` por um armazenamento compartilhado.
4. Domínio próprio + HTTPS. Atualize `NEXT_PUBLIC_APP_URL`, Site URL do Supabase e o webhook do Stripe.

## Desenvolvimento no Windows

- Docker Desktop precisa estar aberto antes de `npx supabase start`.
- Use `127.0.0.1` (não `localhost`) para coincidir com o Supabase local; `next.config.ts` libera essa origem para o HMR.
