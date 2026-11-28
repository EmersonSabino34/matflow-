# Telas do MATFLOW

As 35 páginas do app, agrupadas como no menu. Cada imagem mostra a primeira tela da página (1366 px de largura) e o endereço dela no app.

> Capturas da academia de demonstração local (`npm run seed:demo`). Todos os nomes marcados com [DEMO] são fictícios.

## Sumário

- [Administrador da academia](#administrador-da-academia)
- [Aluno e responsável](#aluno-e-responsável)
- [Site e acesso](#site-e-acesso)
- [Superadmin da plataforma](#superadmin-da-plataforma)
- [No celular](#no-celular)

## Administrador da academia

Dono, administradores e professores. A ordem segue o menu.

### Início

**Início (painel do administrador)** · `/a/[academia]`

> Simplificada: Ações rápidas, aulas do dia com botão de chamada e “Precisa da sua atenção”. Os números ficam no fim.

<img src="screenshots/painel.png" alt="Início (painel do administrador)" width="900">

### Aulas

**Aulas — agenda da semana** · `/a/[academia]/schedule`

<img src="screenshots/agenda-semana.png" alt="Aulas — agenda da semana" width="900">

**Aulas — agenda do mês** · `/a/[academia]/schedule?view=month`

<img src="screenshots/agenda-mes.png" alt="Aulas — agenda do mês" width="900">

**Aulas — turmas e horários** · `/a/[academia]/classes`

> Simplificada: Nome, professor, público e dias. Capacidade, nível, idades e cor em “Mais opções”.

<img src="screenshots/turmas.png" alt="Aulas — turmas e horários" width="900">

**Turma — detalhes** · `/a/[academia]/classes/[turma]`

<img src="screenshots/turma-detalhe.png" alt="Turma — detalhes" width="900">

**Chamada da aula** · `/a/[academia]/sessions/[aula]`

> Simplificada: “Marcar todos presentes” e botões com texto (Presente, Falta, Justificar).

<img src="screenshots/chamada.png" alt="Chamada da aula" width="900">

### Alunos

**Alunos — lista** · `/a/[academia]/students`

<img src="screenshots/alunos.png" alt="Alunos — lista" width="900">

**Alunos — cadastrar** · `/a/[academia]/students/new`

> Simplificada: Só o essencial à vista; responsável aparece quando o aluno é menor; o resto em “Mais informações”.

<img src="screenshots/aluno-novo.png" alt="Alunos — cadastrar" width="900">

**Aluno — ficha e passaporte** · `/a/[academia]/students/[aluno]`

> Simplificada: Registrar autorização virou um botão discreto que só pede o nome quando clicado.

<img src="screenshots/aluno-detalhe.png" alt="Aluno — ficha e passaporte" width="900">

**Aluno — editar** · `/a/[academia]/students/[aluno]/edit`

<img src="screenshots/aluno-editar.png" alt="Aluno — editar" width="900">

### Graduação

**Graduação** · `/a/[academia]/graduation`

> Simplificada: Registro em primeiro plano; o sistema de faixas fica recolhido no fim da página.

<img src="screenshots/graduacao.png" alt="Graduação" width="900">

### Comunidade

**Comunidade — mural** · `/a/[academia]/community`

<img src="screenshots/mural.png" alt="Comunidade — mural" width="900">

**Comunidade — eventos** · `/a/[academia]/events`

<img src="screenshots/eventos.png" alt="Comunidade — eventos" width="900">

**Evento — detalhes** · `/a/[academia]/events/[evento]`

<img src="screenshots/evento-detalhe.png" alt="Evento — detalhes" width="900">

**Comunidade — aniversários** · `/a/[academia]/birthdays`

<img src="screenshots/aniversarios.png" alt="Comunidade — aniversários" width="900">

### Telão

**Telão — controle** · `/a/[academia]/arena`

<img src="screenshots/telao-controle.png" alt="Telão — controle" width="900">

### Configurações

**Configurações — academia** · `/a/[academia]/settings`

<img src="screenshots/config-academia.png" alt="Configurações — academia" width="900">

**Configurações — equipe e convites** · `/a/[academia]/team`

<img src="screenshots/config-equipe.png" alt="Configurações — equipe e convites" width="900">

**Configurações — QR para imprimir** · `/a/[academia]/settings/qr`

<img src="screenshots/config-qr.png" alt="Configurações — QR para imprimir" width="900">

**Configurações — assinatura** · `/a/[academia]/billing`

<img src="screenshots/config-assinatura.png" alt="Configurações — assinatura" width="900">

**Configurações — primeiros passos** · `/a/[academia]/setup`

<img src="screenshots/config-primeiros-passos.png" alt="Configurações — primeiros passos" width="900">

### Outras

**Notificações** · `/a/[academia]/notifications`

<img src="screenshots/notificacoes.png" alt="Notificações" width="900">

**Minhas academias** · `/app`

<img src="screenshots/trocar-academia.png" alt="Minhas academias" width="900">

**Alterar senha** · `/account/password`

<img src="screenshots/alterar-senha.png" alt="Alterar senha" width="900">

## Aluno e responsável

O que alunos e pais veem depois de aceitar o convite.

**Família — início** · `/a/[academia]`

<img src="screenshots/familia-inicio.png" alt="Família — início" width="900">

**Família — passaporte** · `/a/[academia]/me`

<img src="screenshots/familia-passaporte.png" alt="Família — passaporte" width="900">

**Família — horários** · `/a/[academia]/schedule`

<img src="screenshots/familia-horarios.png" alt="Família — horários" width="900">

## Site e acesso

Páginas abertas e a tela da TV antes de conectar.

**Site — página inicial** · `/`

<img src="screenshots/site-inicio.png" alt="Site — página inicial" width="900">

**Site — preços** · `/pricing`

<img src="screenshots/site-precos.png" alt="Site — preços" width="900">

**Entrar** · `/login`

<img src="screenshots/login.png" alt="Entrar" width="900">

**Criar conta** · `/signup`

<img src="screenshots/cadastro.png" alt="Criar conta" width="900">

**Recuperar senha** · `/forgot-password`

<img src="screenshots/recuperar-senha.png" alt="Recuperar senha" width="900">

**Telão (tela da TV antes de conectar)** · `/arena`

<img src="screenshots/telao-tv.png" alt="Telão (tela da TV antes de conectar)" width="900">

## Superadmin da plataforma

Visão de quem opera o MATFLOW.

**Superadmin — plataforma** · `/admin`

<img src="screenshots/superadmin.png" alt="Superadmin — plataforma" width="900">

**Superadmin — planos** · `/admin/plans`

<img src="screenshots/superadmin-planos.png" alt="Superadmin — planos" width="900">

## No celular

<p>
  <img src="screenshots/painel-m.png" alt="Início (painel do administrador) no celular" width="220">
  <img src="screenshots/chamada-m.png" alt="Chamada da aula no celular" width="220">
  <img src="screenshots/aluno-novo-m.png" alt="Alunos — cadastrar no celular" width="220">
  <img src="screenshots/familia-inicio-m.png" alt="Família — início no celular" width="220">
</p>

[← Voltar ao README](../README.md)
