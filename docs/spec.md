# Especificação — Transportes em tempo real (Carris Metropolitana)

Versão de 19 dez 2026

## Visão geral

**Pontual** (nome provisório) é uma plataforma web que acompanha os autocarros da Carris Metropolitana em tempo real e mede, com dados históricos, quão pontual é cada linha e cada paragem. O objetivo é um projeto de portfólio completo, em produção, a custo zero, implementado com o Claude Code.

**Problema.** As apps existentes mostram onde está o autocarro agora, mas não respondem a perguntas como “a linha 1720 costuma atrasar às 8h?” ou “qual a paragem mais imprevisível da minha zona?”. O Pontual guarda o histórico das posições, compara-o com os horários planeados (GTFS) e transforma-o em estatísticas de atraso.

**Objetivos**

1. Mapa ao vivo com a posição de todos os veículos, atualizado a cada poucos segundos.
2. Estatísticas de atraso por linha, paragem, dia da semana e hora.
3. Previsão simples de chegada a uma paragem, baseada no histórico (diferenciador).
4. Sistema em produção, com URL público, CI/CD, testes, métricas e documentação de arquitetura.

**Critérios de sucesso**

| Critério | Meta |
| --- | --- |
| Disponibilidade da ingestão | ≥ 99% das janelas de 1 min com dados num mês |
| Latência da API (p95) | < 200 ms nos endpoints de leitura |
| Cobertura de testes do domínio | ≥ 80% (ingestão e cálculo de atrasos) |
| Custo mensal | 0 € |
| Utilizadores reais | ≥ 10 pessoas a usar a app pelo menos uma vez por semana |
| Documentação | README completo, diagrama, ≥ 5 ADRs |

## Âmbito

O projeto entrega-se em três níveis: um MVP que já vale a pena mostrar, uma versão completa e um diferenciador que o separa dos repositórios semelhantes que já existem.

**MVP (já mostrável)**

- Ingestão periódica das posições dos veículos e dos dados estáticos (linhas, paragens, padrões).
- Base de dados PostgreSQL + PostGIS com as posições recentes.
- API REST com linhas, paragens e veículos.
- Mapa ao vivo (MapLibre) com filtro por linha.
- Deploy público com HTTPS e README com diagrama.

**Versão completa**

- Cálculo de atrasos: cada passagem observada numa paragem é comparada com o horário GTFS.
- Agregados históricos (TimescaleDB) por linha, paragem, dia da semana e hora.
- Dashboards de pontualidade na app (rankings, mapa de calor por hora).
- Atualizações em tempo real para o browser por Server-Sent Events.
- Resiliência a falhas da API externa: retry com backoff, servir dados antigos marcados como tal.
- Métricas Prometheus + Grafana, alertas básicos.
- PWA instalável, acessível (WCAG 2.1 AA).

**Diferenciador (escolher pelo menos um)**

- Previsão de chegada à paragem com base no atraso histórico para a mesma linha, paragem e hora, comparada com o horário oficial. Publicar o erro médio da previsão.
- Relatório público mensal gerado automaticamente (“as 10 linhas mais pontuais e menos pontuais”).
- Alertas pessoais: “avisa-me se o meu autocarro das 8h10 vier mais de 5 min atrasado” (Web Push).

**Fora de âmbito**

- Outros operadores (CP, Metro, Carris Lisboa) na primeira versão; a arquitetura deve permitir acrescentá-los depois.
- Planeamento de viagens com transbordos.
- Contas de utilizador com password (os alertas usam subscrições anónimas de Web Push).
- App nativa Android/iOS.

## Direção do produto (revisão de 20 dez 2026)

O Pontual passa a ser, em primeiro lugar, uma aplicação para as deslocações diárias: pensada para telemóvel, sem contas, com o tempo até ao próximo autocarro como informação principal. A pontualidade passa para uma secção secundária. Onde esta secção e as restantes divergirem, vale esta.

**Navegação.** Início, Mapa, Linhas, Paragens, Favoritos, Estatísticas e Sobre. No telemóvel, barra inferior com Início, Mapa, Pesquisa, Favoritos e Mais.

**Fiabilidade.** Nunca se mostram números inventados. Sem atrasos calculados, a app mostra o horário previsto e diz que ainda não há dados suficientes. Acessibilidade sem fonte fiável aparece como “Sem informação”.

**Fases desta revisão**

| Fase | Conteúdo |
| --- | --- |
| A | Navegação, Início, favoritos locais, linhas e paragens simplificadas |
| B | Estimativas oficiais de chegada, avisos de serviço, mapa, “quando devo sair” |
| C | PWA (instalável, abre sem rede, nunca guarda tempos) e publicação |
| D | Cálculo de atrasos, Estatísticas, alternativas em caso de atraso |
| E | Rotinas com Web Push e previsão Pontual |

## Fontes de dados

Todos os dados vêm da API pública da Carris Metropolitana, versão 2, que não pede chave de acesso. A versão 1 vai ser descontinuada e não deve ser usada.

| Fonte | O que dá | Uso no Pontual |
| --- | --- | --- |
| `GET /v2/vehicles` | Posição atual de todos os veículos, mais metadados (modelo, lugares, ocupação quando existe) | Ingestão em tempo real |
| GTFS-RT Vehicle Positions (Protobuf) | As mesmas posições no formato standard GTFS-RT | Alternativa à JSON; torna o ingestor reutilizável noutros operadores |
| GTFS estático (zip) | Linhas, paragens, viagens, horários, shapes | Horário planeado para calcular atrasos |
| Endpoints de linhas, paragens, padrões e shapes | Os mesmos dados estáticos já em JSON e GeoJSON | Desenho do mapa e pesquisa |
| Estimativas de chegada (ETAs) por paragem | Previsão oficial | Comparação com a previsão própria (diferenciador) |
| GTFS-RT Service Alerts | Perturbações no serviço | Mostrar avisos na app |

Base URL: `https://api.carrismetropolitana.pt/v2/`. Documentação oficial em [docs.carrismetropolitana.pt](https://docs.carrismetropolitana.pt/api) e código em [github.com/carrismetropolitana/api](https://github.com/carrismetropolitana/api). Existe também um pacote NPM com os tipos TypeScript das respostas.

**Regras de uso**

- Licença dos dados: CC BY 4.0. A app e o README têm de mostrar a atribuição à Carris Metropolitana / TML.
- Frequência: a TML sugere atualizar as posições a cada poucos segundos; o Pontual usa 10 s por omissão (configurável) para poupar recursos.
- O GTFS estático é descarregado uma vez por dia (e quando muda o hash do ficheiro).
- Enviar um `User-Agent` identificável com contacto.

**Primeira tarefa da Fase 0:** confirmar na documentação atual os caminhos exatos de cada endpoint, os campos das respostas e eventuais limites de pedidos, e guardar exemplos reais em `fixtures/` para os testes.

## Arquitetura

Todo o backend corre numa VM gratuita com Docker Compose. O ingestor alimenta o Redis (estado atual) e o PostgreSQL (histórico); o worker transforma posições em atrasos; a API só lê.

```mermaid
flowchart TB
  carris["API Carris Metropolitana<br/>posições, GTFS, ETAs (v2)"]
  subgraph vm["VM Oracle Always Free · Docker Compose"]
    ing["Ingestor<br/>valida, deduplica, grava"]
    wk["Worker de atrasos<br/>passagens e atraso vs GTFS"]
    mon["Prometheus + Grafana<br/>métricas"]
    redis[("Redis<br/>posições atuais, pub/sub")]
    pg[("PostgreSQL<br/>PostGIS + TimescaleDB")]
    api["API FastAPI<br/>REST + SSE, só leitura"]
    caddy["Caddy<br/>HTTPS e proxy reverso"]
  end
  browser["Browser<br/>SPA React (Cloudflare Pages)"]
  ci["GitHub Actions<br/>CI, imagens no GHCR"]
  carris -->|a cada 10 s| ing
  ing -->|snapshot + pub/sub| redis
  ing --> pg
  wk <-->|lê posições, grava atrasos| pg
  api --> redis
  api --> pg
  caddy --> api
  browser -->|HTTPS e SSE| caddy
  ci -->|deploy por SSH| vm
```

O browser carrega a SPA a partir do Cloudflare Pages e fala apenas com o Caddy, que encaminha para a API. Postgres, Redis e Grafana nunca ficam expostos à internet.

## Stack tecnológica e infraestrutura a custo zero

Todo o backend corre numa única VM gratuita com Docker Compose; o frontend é estático e fica num CDN gratuito. Custo previsto: 0 € por mês.

| Camada | Escolha | Porquê |
| --- | --- | --- |
| Ingestor e worker de atrasos | Python 3.12, asyncio, httpx, Pydantic | Simples para I/O concorrente; bom ecossistema GTFS |
| API | FastAPI + SQLAlchemy 2 (async) + asyncpg | OpenAPI gerado automaticamente, tipado, rápido |
| Base de dados | PostgreSQL 16 + PostGIS + TimescaleDB | Geoespacial, séries temporais, agregados contínuos e retenção automática |
| Cache e pub/sub | Redis 7 | Snapshot das posições atuais e difusão para os clientes SSE |
| Frontend | React + Vite + TypeScript, MapLibre GL, TanStack Query | SPA estática, deploy gratuito, mapa vetorial open-source |
| Tiles do mapa | OpenFreeMap (ou plano gratuito da MapTiler) | Sem custos; não usar os tiles do openstreetmap.org em produção |
| Proxy e HTTPS | Caddy | Certificados Let’s Encrypt automáticos |
| Observabilidade | Prometheus + Grafana (+ Loki opcional) | Métricas e logs, standard da indústria |
| Testes | pytest, pytest-asyncio, Testcontainers, Vitest, Playwright | Testes reais contra Postgres em container |
| Qualidade | Ruff, mypy, ESLint, Prettier, pre-commit | Estilo e tipos verificados no CI |
| CI/CD | GitHub Actions + GitHub Container Registry | Gratuito para repositórios públicos |
| IaC | Terraform (provider OCI) + cloud-init | VM reproduzível com `terraform apply` |

**Alojamento**

- **Backend:** Oracle Cloud Always Free, VM ARM Ampere A1 (limite atual: 2 OCPU e 12 GB de RAM no total). Imagens Docker multi-arquitetura (`linux/arm64`).
- **Frontend:** Cloudflare Pages (ou Vercel/GitHub Pages).
- **Domínio:** subdomínio gratuito (DuckDNS ou o do Cloudflare Pages). Domínio próprio opcional.
- **Backups:** `pg_dump` diário comprimido para o Object Storage gratuito da Oracle, com rotação de 7 dias.
- **Plano B:** PC antigo ou Raspberry Pi em casa, exposto por Cloudflare Tunnel. O mesmo `docker-compose.yml` serve para os dois casos.

**Alternativa para o mercado português:** a API pode ser feita em Java 21 + Spring Boot 3, a stack mais pedida em Portugal. Se for essa a escolha, registar a decisão num ADR e manter o ingestor em Python ou passá-lo também para Java.

## Modelo de dados e retenção

O detalhe bruto só se guarda durante 7 dias; o que fica para sempre são agregados pequenos. Isto mantém a base de dados com poucos GB e é uma decisão de engenharia a documentar num ADR.

**Tabelas estáticas (do GTFS, recarregadas diariamente)**

| Tabela | Colunas principais |
| --- | --- |
| `gtfs_feed` | `id`, `sha256`, `downloaded_at`, `valid_from`, `valid_to` |
| `line` | `id`, `short_name`, `long_name`, `color`, `text_color` |
| `route` / `pattern` | `id`, `line_id`, `direction`, `headsign`, `shape` (`geometry(LineString, 4326)`) |
| `stop` | `id`, `name`, `location` (`geometry(Point, 4326)`), `municipality` |
| `pattern_stop` | `pattern_id`, `stop_id`, `sequence`, `dist_traveled_m` |
| `trip` | `id`, `pattern_id`, `service_id` |
| `stop_time` | `trip_id`, `stop_id`, `sequence`, `scheduled_arrival` (segundos desde a meia-noite de serviço) |
| `calendar_date` | `service_id`, `date` |

**Tabelas de tempo real (TimescaleDB)**

| Tabela | Colunas principais | Retenção |
| --- | --- | --- |
| `vehicle_position` (hypertable) | `observed_at`, `vehicle_id`, `trip_id`, `pattern_id`, `line_id`, `location` (Point), `bearing`, `speed`, `occupancy`; chave única `(vehicle_id, observed_at)` | 7 dias |
| `stop_passage` (hypertable) | `passed_at`, `trip_id`, `stop_id`, `vehicle_id`, `scheduled_at`, `delay_s`, `method` (`gps_proximity` ou `interpolated`) | 90 dias |
| `delay_hourly` (continuous aggregate de `stop_passage`) | `bucket` (1 h), `line_id`, `stop_id`, `n`, `avg_delay_s`, `p50`, `p90`, `pct_on_time` | Sem limite |
| `delay_daily_line` (continuous aggregate) | `day`, `line_id`, `n`, `avg_delay_s`, `pct_on_time` | Sem limite |
| `ingest_run` | `started_at`, `source`, `status`, `n_records`, `duration_ms`, `error` | 30 dias |

**Definições**

- **A horas:** passagem entre 1 min adiantado e 5 min atrasado (configurável; regista o critério no README).
- **Dia de serviço:** viagens depois da meia-noite pertencem ao dia de serviço anterior, como no GTFS (horários como `25:10:00`).
- **Fuso horário:** tudo guardado em UTC (`timestamptz`); conversão para `Europe/Lisbon` só na apresentação.

**Estimativa de volume:** cerca de 1000 veículos ativos, gravados de 10 em 10 s nas horas de ponta, dão alguns milhões de linhas por dia em `vehicle_position`. Com compressão do TimescaleDB depois de 1 dia e retenção de 7 dias, o total deve ficar abaixo de 10 GB. Medir o tamanho real na Fase 1 e ajustar.

**Migrações:** Alembic, uma migração por alteração, testadas no CI contra uma base vazia.

## Componentes

O sistema tem quatro serviços da aplicação, cada um com uma responsabilidade e testes próprios.

### 1. Ingestor (`ingestor`)

- Loop assíncrono que chama `/v2/vehicles` a cada `POLL_INTERVAL_S` (10 s por omissão).
- Valida cada registo com Pydantic; registos inválidos são contados numa métrica e descartados, nunca derrubam o loop.
- Deduplica por `(vehicle_id, observed_at)`: se o timestamp do veículo não mudou, não grava.
- Grava em lote (`COPY` ou `INSERT … ON CONFLICT DO NOTHING`) em `vehicle_position`.
- Atualiza em Redis o snapshot atual (`vehicles:current`, um hash por veículo, TTL de 2 min) e publica as alterações no canal `vehicles:updates`.
- Falhas da API externa: retry com backoff exponencial e jitter (máx. 60 s), circuit breaker simples e métrica `upstream_errors_total`.
- Tarefa diária (03:30 Europe/Lisbon): descarregar o GTFS, comparar o SHA-256 e, se mudou, carregar numa transação para tabelas novas e trocar.

### 2. Worker de atrasos (`delay-worker`)

Transforma posições GPS em passagens por paragem com atraso. É a parte mais difícil e a que mais vale na entrevista.

1. A cada 30 s, lê as posições novas de cada viagem ativa.
2. Projeta cada posição na shape do padrão (PostGIS `ST_LineLocatePoint`) para obter a distância percorrida.
3. Quando a distância passa a de uma paragem (`pattern_stop.dist_traveled_m`), interpola linearmente o instante de passagem entre as duas posições vizinhas.
4. Vai buscar o `scheduled_arrival` dessa viagem nessa paragem e calcula `delay_s`.
5. Grava em `stop_passage` de forma idempotente (chave `(trip_id, stop_id)`), para que reprocessar não duplique.

Casos-limite a tratar e testar: posições fora de ordem, saltos de GPS (descartar se a velocidade implícita for > 120 km/h), veículo parado no terminal, viagens que passam a meia-noite, paragens muito próximas, viagens sem `trip_id`.

### 3. API (`api`)

- FastAPI, apenas leitura, sem autenticação (dados públicos).
- Lê o estado atual do Redis e o histórico do Postgres.
- Cache HTTP (`Cache-Control`, `ETag`) nos endpoints estáticos e de estatísticas.
- Rate limiting por IP (ex.: 120 pedidos/min) para proteger a VM.
- Endpoint SSE que reencaminha o canal Redis para o browser.
- `/healthz` (vivo) e `/readyz` (Postgres e Redis acessíveis, última ingestão há menos de 2 min) e `/metrics`.

### 4. Frontend (`web`)

- **Mapa ao vivo:** veículos como pontos orientados pela direção, cor da linha, filtro por linha, clique para ver viagem e atraso atual.
- **Página de linha:** percurso no mapa, lista de paragens, gráfico de atraso médio por hora, % a horas nos últimos 30 dias.
- **Página de paragem:** próximas chegadas (oficial vs. previsão Pontual), atraso típico por hora.
- **Rankings:** linhas mais e menos pontuais da semana.
- **Sobre:** como os atrasos são calculados, limitações, atribuição dos dados.
- PWA instalável, modo escuro, interface em português, mobile-first.
- Se a ingestão estiver parada, mostrar um aviso “dados de há X minutos” em vez de dados falsos.

## API REST e tempo real

Todos os endpoints ficam sob `/api/v1`, devolvem JSON e estão documentados em OpenAPI (`/api/docs`). Erros seguem o formato RFC 9457 (`application/problem+json`).

| Método e caminho | Devolve | Cache |
| --- | --- | --- |
| `GET /api/v1/lines` | Lista de linhas (id, nome, cor) | 1 h |
| `GET /api/v1/lines/{line_id}` | Linha com padrões, shapes (GeoJSON) e paragens | 1 h |
| `GET /api/v1/stops?bbox=&q=` | Paragens numa área ou por nome | 1 h |
| `GET /api/v1/stops/{stop_id}` | Paragem e linhas que a servem | 1 h |
| `GET /api/v1/vehicles?line_id=` | Posições atuais (do Redis), com `observed_at` e `data_age_s` | 5 s |
| `GET /api/v1/stops/{stop_id}/arrivals` | Próximas chegadas: horário, ETA oficial, previsão Pontual | 15 s |
| `GET /api/v1/stats/lines?from=&to=` | Ranking de pontualidade por linha | 10 min |
| `GET /api/v1/stats/lines/{line_id}/hourly?days=30` | Atraso médio, p90 e % a horas por hora do dia | 10 min |
| `GET /api/v1/stats/stops/{stop_id}/hourly?days=30` | O mesmo por paragem | 10 min |
| `GET /api/v1/stream/vehicles?line_id=` | Server-Sent Events com as alterações de posição | — |
| `GET /api/v1/status` | Última ingestão, n.º de veículos ativos, versão do GTFS | — |
| `GET /healthz`, `/readyz`, `/metrics` | Saúde e métricas Prometheus (`/metrics` só na rede interna) | — |

**Exemplo de resposta de `/vehicles`**

```json
{
  "generated_at": "2026-12-19T18:40:05Z",
  "data_age_s": 4,
  "vehicles": [
    {
      "vehicle_id": "41|1234",
      "line_id": "1720",
      "trip_id": "1720_0_1|...",
      "lat": 38.7369,
      "lon": -9.1427,
      "bearing": 270,
      "speed_kmh": 23.5,
      "current_delay_s": 180,
      "observed_at": "2026-12-19T18:40:01Z"
    }
  ]
}
```

Os valores acima são ilustrativos; os formatos reais dos IDs vêm dos dados da Carris Metropolitana.

**Porquê SSE e não WebSockets:** o fluxo é só do servidor para o cliente, SSE funciona sobre HTTP normal, atravessa o Caddy sem configuração especial e reconecta sozinho. Registar num ADR.

## Qualidade e operação

Nenhuma funcionalidade conta como feita sem testes, CI verde e documentação atualizada.

**Testes**

| Tipo | O quê | Ferramenta |
| --- | --- | --- |
| Unitários | Parsing das respostas, dedupe, interpolação de passagens, cálculo de atraso, dia de serviço depois da meia-noite | pytest |
| Propriedades | A interpolação nunca devolve um instante fora do intervalo das duas posições | Hypothesis |
| Integração | Ingestor e worker contra Postgres/Timescale e Redis reais | Testcontainers |
| Contrato | Os fixtures reais da API externa continuam a validar com os modelos Pydantic | pytest + job semanal contra a API viva |
| API | Endpoints, códigos de erro, cache headers | pytest + httpx |
| Frontend | Componentes e hooks | Vitest + Testing Library |
| Ponta a ponta | Abrir o mapa, filtrar uma linha, abrir uma paragem | Playwright, com backend de dados sintéticos |
| Carga | p95 dos endpoints de leitura com 50 utilizadores concorrentes | k6 (resultados no README) |

**CI/CD (GitHub Actions)**

1. Em cada PR: lint (Ruff, ESLint), tipos (mypy, tsc), testes, build das imagens, scan de vulnerabilidades (Trivy).
2. Em cada merge para `main`: build multi-arch, push para o GHCR com a tag do commit, deploy por SSH na VM (`docker compose pull && docker compose up -d`), smoke test a `/readyz`.
3. Rollback: voltar a fazer deploy da tag anterior (documentado no runbook).
4. Frontend: deploy automático no Cloudflare Pages, com pré-visualização por PR.

**Observabilidade**

- Métricas: `ingest_records_total`, `ingest_duration_seconds`, `upstream_errors_total`, `last_ingest_timestamp`, `stop_passages_total`, latência HTTP por rota, ligados SSE.
- Dashboard Grafana versionado em `infra/grafana/`.
- Alertas: ingestão parada há mais de 5 min; erro 5xx acima de 1% durante 10 min; disco acima de 80%.
- SLO publicado: 99% das janelas de 1 min com dados frescos.
- Logs estruturados em JSON com `request_id`.

**Segurança**

- Segredos só em `.env` na VM e GitHub Secrets; `.env.example` no repositório.
- Postgres, Redis, Prometheus e Grafana sem portas públicas; só o Caddy expõe 80/443. Grafana atrás de autenticação.
- Firewall da VM só com 22, 80 e 443; SSH por chave, sem password.
- Dependabot ativo; imagens base mínimas e utilizador não-root nos containers.
- CORS limitado ao domínio do frontend.

**Acessibilidade**

- Alvo WCAG 2.1 AA: contraste, navegação por teclado, labels ARIA.
- O mapa tem sempre uma alternativa em lista (veículos e paragens em tabela), porque um mapa não é acessível a leitores de ecrã.
- Verificação automática com axe-core nos testes Playwright.

## Estrutura do repositório

Um único repositório público (monorepo), com o backend Python partilhado entre ingestor, worker e API.

```text
pontual/
├── CLAUDE.md                 # instruções para o Claude Code (secção CLAUDE.md)
├── README.md
├── LICENSE                   # MIT
├── docker-compose.yml        # stack completa
├── docker-compose.dev.yml    # overrides locais (portas, hot reload)
├── .env.example
├── Makefile                  # make dev, make test, make lint, make seed
├── backend/
│   ├── pyproject.toml        # uv + ruff + mypy + pytest
│   ├── alembic/
│   ├── src/pontual/
│   │   ├── config.py         # pydantic-settings
│   │   ├── db/               # modelos SQLAlchemy, sessões
│   │   ├── carris/           # cliente da API externa + modelos Pydantic
│   │   ├── gtfs/             # download e carregamento do GTFS
│   │   ├── ingestor/         # loop de ingestão
│   │   ├── delays/           # projeção, interpolação, cálculo de atrasos
│   │   ├── api/              # FastAPI: routers, schemas, deps
│   │   └── observability/    # métricas, logging
│   └── tests/
│       ├── fixtures/         # respostas reais gravadas da API e GTFS reduzido
│       ├── unit/
│       └── integration/
├── web/
│   ├── package.json
│   ├── src/{pages,components,hooks,api}/
│   └── e2e/                  # Playwright
├── infra/
│   ├── terraform/            # VM OCI, rede, firewall
│   ├── caddy/Caddyfile
│   ├── prometheus/
│   ├── grafana/              # dashboards versionados
│   └── scripts/              # backup.sh, restore.sh
├── docs/
│   ├── architecture.md
│   ├── runbook.md
│   └── adr/                  # 0001-..., 0002-...
└── .github/workflows/        # ci.yml, deploy.yml, contract-check.yml
```

**ADRs previstos:** 0001 Postgres + TimescaleDB em vez de base de dados de séries temporais dedicada; 0002 SSE em vez de WebSockets; 0003 retenção de 7 dias e agregados; 0004 VM única com Docker Compose em vez de Kubernetes; 0005 método de deteção de passagens (projeção na shape e interpolação).

## Plano de implementação com o Claude Code

O projeto avança em 8 fases. Cada uma termina com algo a funcionar, testes verdes e um commit limpo. O MVP público fica pronto no fim da Fase 3.

**Como trabalhar com o Claude Code**

- Guardar este documento no repositório como `docs/spec.md` (exportar em Markdown) e criar o `CLAUDE.md` da secção seguinte.
- Uma fase por sessão. Começar cada fase em modo de planeamento: pedir o plano, rever, só depois implementar.
- Pedir commits pequenos (um por tarefa) com mensagens Conventional Commits.
- Ler e perceber todo o código gerado antes de aceitar. Na entrevista tens de explicar cada linha.
- No fim de cada fase, pedir uma revisão: “revê o que fizemos nesta fase contra docs/spec.md e lista o que falta”.

### Fase 0: Fundações (1 semana)

Resultado: repositório com estrutura, ferramentas, CI vazio a passar e fixtures reais da API.

```text
Lê docs/spec.md e CLAUDE.md. Estamos na Fase 0.
1. Cria a estrutura de pastas da secção "Estrutura do repositório".
2. Configura backend/ com uv, Ruff, mypy (strict) e pytest; web/ com Vite + React + TypeScript, ESLint e Vitest.
3. Cria docker-compose.dev.yml com Postgres 16 + PostGIS + TimescaleDB e Redis 7.
4. Cria o Makefile (dev, test, lint, fmt) e o .env.example.
5. Cria .github/workflows/ci.yml com lint, tipos e testes para backend e web.
6. Escreve um script que descarrega uma resposta real de /v2/vehicles e um GTFS e guarda versões reduzidas em backend/tests/fixtures/. Antes, confirma na documentação oficial os caminhos e campos dos endpoints e regista-os em docs/carris-api.md.
Mostra-me o plano antes de começar.
```

### Fase 1: Ingestão de posições (1–2 semanas)

Resultado: posições a entrar na base de dados e no Redis, com testes e métricas.

```text
Fase 1 do docs/spec.md: implementa o ingestor.
- Cliente httpx assíncrono para a API v2 com timeouts, retry com backoff exponencial e jitter, e User-Agent configurável.
- Modelos Pydantic validados contra os fixtures.
- Migração Alembic para vehicle_position (hypertable, compressão após 1 dia, retenção 7 dias) e ingest_run.
- Loop com dedupe por (vehicle_id, observed_at), gravação em lote, snapshot em Redis e publicação no canal vehicles:updates.
- Métricas Prometheus da secção "Observabilidade".
- Testes unitários e de integração com Testcontainers, incluindo API externa em baixo e registos inválidos.
No fim, corre o ingestor 30 minutos e diz-me quantas linhas e quantos MB gerou.
```

### Fase 2: GTFS, API e mapa (2 semanas)

Resultado: app local com mapa ao vivo, linhas e paragens.

```text
Fase 2: carrega o GTFS estático (download diário, verificação por SHA-256, troca atómica numa transação) para as tabelas da secção "Modelo de dados". Depois cria a API FastAPI com os endpoints de linhas, paragens, veículos e status da secção "API REST e tempo real", com erros RFC 9457, cache headers e rate limiting. No web/, cria o mapa ao vivo com MapLibre e tiles OpenFreeMap, filtro por linha, páginas de linha e de paragem, e a lista acessível alternativa ao mapa. Testes para tudo.
```

### Fase 3: Deploy em produção (1 semana) — MVP público

Resultado: URL público com HTTPS e deploy automático em cada merge.

```text
Fase 3: prepara o deploy.
- Dockerfiles multi-stage, multi-arch (linux/arm64 e amd64), utilizador não-root.
- docker-compose.yml de produção com Caddy, api, ingestor, postgres, redis, prometheus e grafana; só o Caddy exposto.
- Terraform para uma VM ARM Always Free na Oracle Cloud, com firewall 22/80/443 e cloud-init que instala Docker.
- Workflow deploy.yml: build, push para GHCR, deploy por SSH, smoke test a /readyz.
- Frontend no Cloudflare Pages.
- Scripts de backup e restore para Object Storage, e docs/runbook.md.
Explica-me cada passo que eu tenha de fazer manualmente (contas, segredos, DNS).
```

### Fase 4: Cálculo de atrasos (2 semanas)

Resultado: tabela `stop_passage` preenchida com atrasos fiáveis.

```text
Fase 4: implementa o delay-worker da secção "Componentes". Começa por escrever os testes dos casos-limite (posições fora de ordem, saltos de GPS, terminal, viagens depois da meia-noite, paragens próximas, viagens sem trip_id) com dados sintéticos. Depois implementa projeção na shape com PostGIS, interpolação, cálculo do atraso e gravação idempotente. Escreve o ADR 0005 com o método e as limitações. Por fim, valida com dados reais de um dia: escolhe 3 viagens e mostra-me as passagens calculadas lado a lado com o horário.
```

### Fase 5: Estatísticas e dashboards (1–2 semanas)

Resultado: páginas de pontualidade por linha e paragem e rankings.

```text
Fase 5: cria os continuous aggregates delay_hourly e delay_daily_line, os endpoints /stats e, no web/, os gráficos de atraso por hora, a % a horas e a página de rankings. Inclui o estado "ainda sem dados suficientes" quando n < 20. Testes de API e de componentes.
```

### Fase 6: Tempo real, PWA e acessibilidade (1 semana)

```text
Fase 6: endpoint SSE /stream/vehicles alimentado pelo canal Redis, com heartbeat e limite de ligações; o mapa passa a atualizar por SSE com fallback para polling. Torna a app uma PWA instalável, com modo escuro. Acrescenta testes Playwright com axe-core e corrige os problemas de acessibilidade encontrados. Corre k6 e põe os resultados no README.
```

### Fase 7: Diferenciador (1–2 semanas)

```text
Fase 7: implementa a previsão de chegada Pontual: para uma viagem em curso, previsão = horário planeado + atraso atual ajustado pelo atraso histórico típico (p50) entre a paragem atual e a paragem de destino, para a mesma linha e hora. Guarda as previsões e compara com a passagem real para calcular o erro médio absoluto, também para a ETA oficial. Mostra a comparação na página da paragem e no README.
```

### Fase 8: Polimento para portfólio (1 semana)

```text
Fase 8: revê o projeto inteiro contra docs/spec.md e contra a checklist de portfólio. Escreve o README final (problema, demo, GIF, arquitetura, decisões, resultados com números reais, limitações, como correr), completa os ADRs, o dashboard Grafana e o runbook. Lista o que ainda falta ou está frágil.
```

Tempo total estimado: 10 a 14 semanas a 10–15 h por semana.

## CLAUDE.md sugerido

Copiar este texto para `CLAUDE.md` na raiz do repositório. O Claude Code lê-o no início de cada sessão.

```markdown
# Pontual — instruções para o Claude Code

## Contexto
Plataforma de acompanhamento em tempo real e pontualidade dos autocarros da Carris Metropolitana.
A especificação completa está em docs/spec.md. Lê-a antes de qualquer fase e segue-a.
Projeto de portfólio: qualidade, testes e clareza valem mais do que rapidez.

## Stack
- backend/: Python 3.12, uv, FastAPI, SQLAlchemy 2 async, asyncpg, Alembic, Pydantic v2, httpx, redis-py
- Base de dados: PostgreSQL 16 + PostGIS + TimescaleDB; Redis 7
- web/: React + Vite + TypeScript, MapLibre GL, TanStack Query
- infra/: Docker Compose, Caddy, Terraform (OCI), Prometheus, Grafana

## Comandos
- make dev    # levanta Postgres e Redis locais e os serviços em modo dev
- make test   # todos os testes (backend + web)
- make lint   # ruff, mypy, eslint, tsc
- make fmt    # formatação

## Regras
- Corre make lint e make test antes de dizer que uma tarefa está feita.
- Escreve testes junto com o código; para lógica de atrasos, escreve primeiro os testes.
- Tipagem estrita (mypy strict, TypeScript strict). Sem `Any` sem justificação.
- Datas sempre em UTC (timestamptz); só se converte para Europe/Lisbon na apresentação.
- Nunca chamar a API real da Carris nos testes: usar backend/tests/fixtures/.
- Nunca escrever segredos no código; usar variáveis de ambiente e atualizar .env.example.
- Alterações ao esquema só por migração Alembic.
- Commits pequenos, Conventional Commits (feat:, fix:, test:, docs:, chore:).
- Decisões técnicas relevantes ficam num ADR em docs/adr/.
- Se a especificação for ambígua ou estiver errada, pergunta antes de decidir.
- Código e identificadores em inglês; interface da app e documentação para o utilizador em português de Portugal.

## Atribuição
Dados: Carris Metropolitana / TML, licença CC BY 4.0. Manter a atribuição na app e no README.
```

## Riscos, decisões em aberto e checklist

**Riscos**

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| A API da Carris muda campos ou caminhos | Ingestão parte | Testes de contrato semanais contra a API viva; versão fixa (v2); alerta de ingestão parada |
| Sem capacidade ARM na região Oracle | Atraso no deploy | Tentar noutra altura ou região; usar as VMs AMD gratuitas; plano B em casa com Cloudflare Tunnel |
| Disco cheio por excesso de posições | Base de dados para | Compressão, retenção de 7 dias, alerta a 80% do disco |
| GPS ruidoso dá atrasos errados | Estatísticas pouco fiáveis | Filtros de saltos, mínimo de amostras antes de mostrar, validação manual na Fase 4 |
| `trip_id` em falta ou errado nalgumas posições | Passagens não associadas ao horário | Contar e mostrar a taxa de associação; tentar inferir pela linha, sentido e hora |
| Mudança de limites dos planos gratuitos | Custo inesperado | Rever os limites a cada 3 meses; tudo portável por Docker Compose |

**Decisões em aberto**

- Nome definitivo do projeto e domínio.
- Python ou Java/Spring Boot para a API (ver secção Stack).
- Intervalo de recolha: 10 s ou outro valor, depois de medir o volume na Fase 1.
- Critério de “a horas” (proposto: −1 a +5 min).
- Qual diferenciador fazer primeiro: previsão, relatório mensal ou alertas.

**Checklist de portfólio (antes de partilhar)**

- [ ] URL público a funcionar, com dados de hoje
- [ ] README com problema, GIF/vídeo de 60 s, diagrama, decisões, números reais e limitações
- [ ] Comando único para correr localmente (`make dev`)
- [ ] CI verde com badge no README
- [ ] Cobertura ≥ 80% no domínio, badge publicado
- [ ] Pelo menos 5 ADRs em `docs/adr/`
- [ ] Runbook e dashboard Grafana versionados
- [ ] Resultados de carga (k6) e latência p95 publicados
- [ ] Atribuição CC BY 4.0 visível na app e no README
- [ ] Pelo menos 10 utilizadores reais e feedback registado em issues
- [ ] Histórico de commits limpo e incremental
- [ ] Repositório afixado no GitHub e entrada no CV no formato “fiz X, medido por Y, usando Z”
- [ ] Post no LinkedIn com um gráfico do que os dados revelam

## Fontes

- [Documentação da API da Carris Metropolitana](https://docs.carrismetropolitana.pt/api)
- [Repositório da API no GitHub](https://github.com/carrismetropolitana/api)
- [Oracle Cloud Always Free: recursos](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm)
- [InfoQ: redução dos limites Ampere A1 do Always Free](https://infoq.com/news/2026/07/oracle-cloud-free-tier-limits/)
