# Cypress Evidence Orchestrator

Laboratório sintético que demonstra uma estratégia de QA para observar vários
casos em instantes programados e preservar um dossiê técnico por execução.
Combina Cypress e Bash para executar duas ondas paralelas, distribuir casos em
shards e correlacionar tela, rede, horário e worker.

> Este projeto é uma reconstrução sanitizada de uma estratégia aplicada em
> investigação de qualidade. Não contém URLs, pedidos, hashes, tokens,
> respostas, nomes ou evidências de qualquer empresa ou cliente.

## Capacidades demonstradas

- execução agendada em duas ondas;
- paralelização de workers por shard;
- display virtual Xvfb exclusivo por worker em Linux/CI;
- reexecução dos mesmos casos em momentos diferentes;
- interceptação de request e response;
- captura de status, duração e correlation ID;
- screenshot final por caso;
- vídeo e log separados por wave/shard;
- JSONs de identificação, timeline, rede e observação;
- compactação final do dossiê em `tar.gz`;
- redação automática de cabeçalhos sensíveis;
- configuração pública via `Cypress.expose()` compatível com Cypress 16;
- verificação preventiva antes da publicação.

O teste é observacional: uma resposta não é classificada automaticamente como
correta ou incorreta sem uma regra de negócio validada.

## Arquitetura

```text
Bash orchestrator
├── inicia a aplicação mock local
├── calcula os horários das ondas A e B
├── cria N workers Cypress por onda
├── aguarda todos os processos
├── registra o exit code de cada worker
└── compacta o dossiê

Cypress worker
├── seleciona casos pelo índice do shard
├── aguarda TARGET_AT
├── intercepta /api/check-access
├── abre o caso sintético
├── registra request/response e timeline
└── captura a tela final
```

## Executar

Requisitos: Linux, Node.js 20+, Firefox (ou outro navegador suportado pelo
Cypress), Bash, `curl` e `tar`.

```bash
npm install
npm run sanitize:check
npm run test:evidence
```

O navegador padrão é o Firefox. Para selecionar outro navegador instalado:

```bash
BROWSER=chrome npm run test:evidence
```

Por padrão, a onda A começa aproximadamente 5 segundos após o comando e a onda
B aproximadamente 12 segundos depois. Para horários definidos:

```bash
TARGET_A='2026-12-01T23:59:45-03:00' \
TARGET_B='2026-12-02T00:00:00-03:00' \
SHARD_COUNT=3 \
npm run test:evidence
```

## Organização das evidências

```text
evidence/run-.../
├── 01-run/
│   ├── manifest.json
│   ├── execution.log
│   ├── health.json
│   ├── mock.log
│   ├── logs/
│   └── workers/
├── 02-cases/
│   ├── wave-A/
│   │   └── CASE-001/
│   │       ├── 01-identification.json
│   │       ├── 02-timeline.json
│   │       ├── 03-network-captures.json
│   │       ├── 04-observation.json
│   │       └── 05-final-screen.png
│   └── wave-B/
├── 03-screenshots-staging/
└── 04-videos/
```

Ao final também é criado `evidence/run-....tar.gz`.

## Escopo correto da ferramenta

Cypress captura a aplicação web e as chamadas observadas pelo navegador. Para
auditoria de banco, a evidência SQL deve ser exportada separadamente por um
cliente read-only e correlacionada por identificador e janela temporal. Cypress
não deve ser apresentado como automação de DBeaver ou outro programa desktop.

## Uso responsável

Execute somente contra sistemas próprios ou formalmente autorizados. Em uma
adaptação real, revise a política de dados antes de armazenar bodies, headers,
screenshots ou vídeos. Consulte também [SECURITY.md](SECURITY.md).
