# Recipes are kept to plain commands so they work with both cmd.exe and sh.
COMPOSE = docker compose -f docker-compose.dev.yml
BACKEND = uv run --directory backend
WEB = npm --prefix web run

.PHONY: install dev down test test-backend test-web lint lint-backend lint-web fmt

install:
	uv sync --directory backend
	npm --prefix web ci

dev:
	$(COMPOSE) up -d --wait
	$(WEB) dev

down:
	$(COMPOSE) down

test: test-backend test-web

test-backend:
	$(BACKEND) pytest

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
