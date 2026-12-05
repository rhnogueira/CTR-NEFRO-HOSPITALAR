# Nefrologia Hospitalar - CTR Cuiabá

Aplicativo para celular (e computador) para acompanhar pacientes internados avaliados pela nefrologia: pareceres, diálise hospitalar, evolução e passagem de plantão. Mesma identidade visual do ctr-nefro.

## Módulos
- **Pacientes**: vários hospitais, escala do plantonista (ontem/hoje/amanhã), contadores que filtram (todos, em diálise, candidatos, sem diálise, diálise hoje, realizadas hoje, novos pareceres), alerta de exames novos aguardando avaliação, busca, ordenação e agrupamento por setor.
- **Ficha** com 7 abas:
  - **Hoje**: avaliação por toques (edema, suporte respiratório, DVA, queixas, diurese, BH/UF, evolução clínica, conduta) com o valor anterior ao lado. Salva sozinha e mostra a evolução ao vivo. Barra Salvar · Evolução · Próximo. Deslize o cabeçalho para trocar de paciente.
  - **Cadastro**: categoria dialítica automática, status assistencial, sorologias e histórico de transferências.
  - **Exames**: tabela editável com histórico de correções, linha de TRS e gráficos de tendência.
  - **Diálise**: prescrição em um toque (repetir última, HD, SLEDD, UF isolada, CVVHD citrato), texto padronizado e registro de sessões.
  - **Acessos**, **Evoluções** (versões com autor) e **Documentos** (relatório de transferência/alta).
- **Agenda dialítica** do dia, **Passagem de plantão** (resumida/completa/dialítica, com nome, primeiro nome ou iniciais), **Importar** (PDF ou texto do laudo, e lista de pacientes), **Pacientes antigos**, **Calculadoras**, **Modo escuro**.

Os textos para colar no prontuário usam só hífen simples (-).

## Modo demonstração
Com `firebaseConfig = null` em `js/config.js`, roda com pacientes fictícios salvos só no aparelho.

## Colocar no ar (GitHub + Netlify + Firebase)
1. Crie um repositório novo no GitHub e envie todos os arquivos desta pasta.
2. Netlify: Add new site > Import from Git > escolha o repositório (sem etapa de build).
3. Firebase: projeto novo, Authentication por e-mail/senha com os usuários, Firestore em `southamerica-east1`, regras de `firestore.rules` com os e-mails reais, e o `firebaseConfig` colado em `js/config.js`.
4. Em Authentication > Settings > Authorized domains, adicione o domínio do Netlify.

Com o Firebase ligado, os dados sincronizam em tempo real e o app continua funcionando sem internet.
