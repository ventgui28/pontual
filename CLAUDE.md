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
