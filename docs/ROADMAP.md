# Roadmap e status

Legenda: ✅ pronto e testado · 🟡 parcial · ⏳ próximo · 🔜 fase futura

## Fase 1 — MVP funcional

| Item | Status | Notas |
| --- | --- | --- |
| Autenticação (cadastro, login, recuperação, confirmação) | ✅ | Supabase Auth |
| Multi-tenant com RLS | ✅ | testes de isolamento |
| Cadastro da academia + onboarding guiado | ✅ | “Primeiros passos” a partir de dados reais |
| Alunos (adultos/crianças, responsáveis, autorizações) | ✅ | |
| Professores e equipe (papéis múltiplos, convites) | ✅ | e-mail via Resend opcional |
| Turmas, horários recorrentes, aulas especiais | ✅ | fuso/horário de verão corretos |
| Presença: QR (aula/academia/fixo), chamada, justificativas, histórico | ✅ | check-in pelo app sem QR opcional |
| Perfil do aluno — MATFLOW Passport | ✅ | estatísticas reais |
| Graduação básica configurável | ✅ | indicativo de requisitos; decisão do professor |
| Rede social privada | ✅ | fotos, reações, comentários, moderação |
| Eventos com vagas e lista de espera | ✅ | pagamento do evento na Fase 2 |
| Aniversários | ✅ | notificação diária para a equipe |
| Telão básico (MATFLOW Arena) | ✅ | pareamento, playlist, controle remoto |
| Planos SaaS, teste, limites, Stripe | ✅ | requer credenciais Stripe para cobrar |
| Superadmin | ✅ | métricas, academias, planos |
| Painel do administrador simplificado | ✅ | menu com 7 itens e abas, ações rápidas, chamada em um clique, formulários com o essencial ([telas](TELAS.md)) |
| Notificações internas | ✅ | cancelamento/reagendamento, vaga em evento, graduação, aniversário |
| PWA instalável | 🟡 | manifest e ícone; falta service worker (offline) e push |
| Reserva de aula por sessão e lista de espera de turmas (seção 7) | ⏳ | hoje: matrícula na turma + capacidade |
| Avatar do perfil do usuário | ⏳ | bucket `avatars` e políticas prontos |
| Exportação de dados e exclusão da própria conta (RGPD) | ⏳ | apagamento de aluno pela equipe já existe |
| Central de ajuda e tickets (seção 31) | ⏳ | |
| Interface em inglês e espanhol | 🔜 | formatos de data/moeda já seguem o idioma da academia |

## Fase 2 — Financeiro e crescimento 🔜

Planos de mensalidade, cobranças (cartão, SEPA, MB WAY via provedor, Pix), lembretes e recuperação de pagamentos,
despesas e relatórios financeiros, notificações por e-mail/SMS/push/WhatsApp Business oficial com consentimento e preferências,
portal do responsável com pagamentos e documentos/assinatura eletrônica, CRM com funil e aulas experimentais,
importação de alunos por CSV/Excel com pré-visualização e relatório de erros.

Base já preparada: moeda e idioma por academia, plano com recurso `finance`, ledger de eventos de pagamento
(`billing_events`), registro de consentimentos de comunicação, notificações internas com deduplicação.

## Fase 3 — Experiência premium 🔜

Arena avançado (música, programação, aprovação prévia de homenagens, várias playlists), Graduation Show com sorteio
surpresa da ordem e confirmação explícita do professor, Hall of Champions, Mês Perfeito, conquistas e recompensas com
entrega confirmada, Competition Record (lutas individuais, medalhas), Athlete Stats, MATFLOW Heroes (avatares com IA via
camada de abstração de provedor e autorização `ai_processing`), inventário e loja.

Base já preparada: `promotions.ceremony_id`, histórico de presença confiável (status por aula, faltas explícitas no
encerramento da chamada, aulas canceladas neutralizadas), autorizações `ai_processing` e `arena_display`, efeitos no telão.

## Fase 4 — Escala internacional 🔜

Multiunidade avançado (o schema já tem `units` e fuso por unidade), idiomas, moedas, integrações regionais e fiscais,
aplicativos nativos, integrações com federações.
