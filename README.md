# Pontual

Acompanhamento em tempo real e pontualidade dos autocarros da Carris Metropolitana.

> Projeto em construção (Fase 2: horários, API e mapa). A especificação está em
> [docs/spec.md](docs/spec.md).

## O que já faz

- Mapa ao vivo com todos os autocarros, filtro por linha e lista alternativa ao mapa.
- Páginas de linha (percurso e paragens) e de paragem (próximas passagens do horário oficial).
- API só de leitura, documentada em `http://127.0.0.1:8000/api/docs`.

O cálculo de atrasos e as estatísticas vêm nas fases seguintes.

## Correr localmente

Precisas de Docker, [uv](https://docs.astral.sh/uv/), Node 26 e make.

```sh
cp .env.example .env
make install
make dev    # Postgres e Redis, migrações, ingestor, API e site
```

O site fica em `http://localhost:5173`. No primeiro arranque o ingestor descarrega os horários
(GTFS, cerca de 60 MB), o que demora um ou dois minutos e ocupa cerca de 1 GB na base de dados.
Depois atualiza-os todos os dias às 03:30. Também se pode correr `make gtfs` à mão.

```sh
make test   # testes do backend e do site (os de integração precisam do Docker)
make lint
```

O ingestor expõe métricas Prometheus em `http://127.0.0.1:9101/metrics` e a API em
`http://127.0.0.1:8000/metrics`.

## Dados e atribuição

Dados: [Carris Metropolitana](https://www.carrismetropolitana.pt/) / TML, licença
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mapa: [OpenFreeMap](https://openfreemap.org/),
com dados de © OpenStreetMap.

O código está sob a licença [MIT](LICENSE).
