# Pontual

Acompanhamento em tempo real e pontualidade dos autocarros da Carris Metropolitana.

> Projeto em construção (Fase 2: horários, API e mapa). A especificação está em
> [docs/spec.md](docs/spec.md).

## O que já faz

- Início com os próximos autocarros perto de ti e os teus favoritos, sem conta.
- Chegadas com a estimativa oficial quando existe, avisos de serviço e “quando devo sair”.
- Mapa ao vivo, páginas de linha e de paragem.
- Atrasos observados e estatísticas de pontualidade.
- Instalável no telemóvel.
- API só de leitura, documentada em `http://127.0.0.1:8000/api/docs`.

As rotinas com notificações e a previsão própria vêm na fase seguinte.

## Correr localmente

Precisas de Docker, [uv](https://docs.astral.sh/uv/), Node 26 e make.

```sh
cp .env.example .env
make install
make dev    # Postgres e Redis, migrações, ingestor, atrasos, API e site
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

## Atrasos

O `delay-worker` compara a hora a que cada autocarro passa nas paragens com o horário. Uma passagem
conta como **a horas** entre 1 minuto adiantado e 5 minutos atrasado. Só se mostram estatísticas
com pelo menos 20 passagens. O método e as limitações estão no
[ADR 0005](docs/adr/0005-passage-detection.md).

## Dados e atribuição

Dados: [Carris Metropolitana](https://www.carrismetropolitana.pt/) / TML, licença
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mapa: [OpenFreeMap](https://openfreemap.org/),
com dados de © OpenStreetMap.

O código está sob a licença [MIT](LICENSE).
