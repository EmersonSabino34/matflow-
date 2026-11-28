# Segurança, privacidade e RGPD/LGPD

## Implementado

| Controle | Onde |
| --- | --- |
| Isolamento por academia com Row Level Security em **todas** as tabelas | `supabase/migrations/*`, teste de schema |
| Controle de acesso por papel (proprietário, admin, professor, aluno, responsável) | helpers `is_staff`, `is_manager`, `can_view_student` |
| Proteção de rotas (proxy) + verificação de sessão em cada página e ação | `proxy.ts`, `lib/auth/dal.ts` |
| Validação no servidor (Zod) + constraints no Postgres | Server Actions, `check` constraints |
| Superadmin sem acesso a dados pessoais das academias (só agregados) | RPCs `admin_*` |
| Notas da equipe separadas do registro do aluno (o aluno nunca as vê) | `student_notes` |
| Ligação conta ↔ aluno apenas por convite aceito pelo e-mail correto | `accept_invitation`, trigger `students_guard` |
| Tokens de convite e de telão guardados apenas como hash | `invitations.token_hash`, `arena_displays.token_hash` |
| QR de check-in assinado (HMAC) e com validade curta | `checkin_sign` |
| Log de auditoria (academia criada, convites, papéis, graduações, aulas canceladas, status da academia) | `audit_logs` |
| Histórico de alterações de presença | `attendance_changes` |
| Rate limiting: endpoints do telão (por IP/token), criação de academias e convites (no banco) | `lib/rate-limit.ts`, RPCs |
| Proteção contra open redirect, sign-out apenas por POST | `safeNextPath`, `/auth/signout` |
| Webhooks com assinatura verificada e idempotência | `lib/billing/stripe.ts` |
| Dados de cartão nunca passam pelo MATFLOW (Stripe Checkout) | — |
| Storage privado por caminho de academia; fotos de alunos visíveis só a quem pode ver o aluno | políticas `storage.objects` |

## Consentimentos (incluindo menores)

- Registro **append-only** (`consents`): cada autorização ou revogação é uma nova linha com quem, quando e como (papel, app, assinatura eletrônica).
- Tipos: uso de imagem, exibição no telão, visibilidade na comunidade, comunicações, participação em eventos, avatares com IA.
- Sem registro = **não autorizado**. Telão e listas para outros membros só mostram quem autorizou; foto exige autorização de imagem.
- Responsáveis gerenciam as autorizações dos filhos no portal; alunos adultos gerenciam as próprias.
- O telão nunca exibe faltas, derrotas ou dados de contato.
- Publicar fotos no mural mostra um aviso sobre autorização, especialmente de menores; fotos só vão ao telão após aprovação da equipe.

## Direitos do titular

- **Apagamento**: gestores podem excluir um aluno definitivamente (dados, presenças, graduações, autorizações e fotos).
- **Pendente**: exportação de dados em formato portátil (aluno/responsável), exclusão da própria conta de usuário pelo app,
  política de retenção automática (ex.: inativos há N anos). Planejado para a próxima iteração — ver ROADMAP.

## Operação

- **Backups**: usar Point-in-Time Recovery do Supabase (plano pago) e um backup lógico periódico (`supabase db dump`) guardado fora do projeto.
- **Recuperação**: testar restauração trimestralmente num projeto separado.
- **Segredos**: `SUPABASE_SECRET_KEY`, `STRIPE_*`, `CRON_SECRET` apenas no ambiente do servidor; nunca em variáveis `NEXT_PUBLIC_*`.
- **Treino de modelos**: imagens de alunos não são usadas para treinar modelos. O módulo Heroes (Fase 3) exigirá a autorização `ai_processing`.
