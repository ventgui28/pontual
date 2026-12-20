# Recipes are kept to plain commands so they work with both cmd.exe and sh.
COMPOSE = docker compose -f docker-compose.dev.yml
BACKEND = uv run --directory backend
WEB = npm --prefix web run

.PHONY: install dev dev-web migrate ingest delays api gtfs down test test-backend test-web lint lint-backend lint-web fmt

install:
	uv sync --directory backend
	npm --prefix web ci

dev:
	$(COMPOSE) up -d --wait
	$(MAKE) migrate
	$(MAKE) -j4 dev-web ingest delays api

dev-web:
	$(WEB) dev

migrate:
	$(BACKEND) alembic upgrade head

gtfs:
	$(BACKEND) python -m pontual.gtfs

api:
	$(BACKEND) python -m pontual.api

ingest:
	$(BACKEND) python -m pontual.ingestor

delays:
	$(BACKEND) python -m pontual.delays

down:
	$(COMPOSE) down

test: test-backend test-web

test-backend:
	$(BACKEND) pytest --cov=pontual --cov-report=term

test-web:
	$(WEB) test

lint: lint-backend lint-web

lint-backend:
	$(BACKEND) ruff check .
	$(BACKEND) ruff format --check .
	$(BACKEND) mypy

lint-web:
	$(WEB) lint
	$(WEB) typecheck

fmt:
	$(BACKEND) ruff check --fix .
	$(BACKEND) ruff format .
	$(WEB) fmt
