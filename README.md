# Pontual

Acompanhamento em tempo real e pontualidade dos autocarros da Carris Metropolitana.

> Projeto em construção (Fase 1: ingestão de posições). A especificação está em [docs/spec.md](docs/spec.md).

## Correr localmente

Precisas de Docker, [uv](https://docs.astral.sh/uv/), Node 26 e make.

```sh
cp .env.example .env
make install
make dev    # Postgres e Redis locais, migrações, ingestor e servidor web
make test
make lint
```

O ingestor grava as posições no TimescaleDB, mantém o estado atual no Redis e expõe métricas
Prometheus em `http://127.0.0.1:9101/metrics`. Os testes de integração precisam do Docker.

## Dados e atribuição

Dados: [Carris Metropolitana](https://www.carrismetropolitana.pt/) / TML, licença
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

O código está sob a licença [MIT](LICENSE).
