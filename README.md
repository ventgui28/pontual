# Pontual

Acompanhamento em tempo real e pontualidade dos autocarros da Carris Metropolitana.

> Projeto em construção (Fase 0: fundações). A especificação está em [docs/spec.md](docs/spec.md).

## Correr localmente

Precisas de Docker, [uv](https://docs.astral.sh/uv/), Node 26 e make.

```sh
cp .env.example .env
make install
make dev    # Postgres e Redis locais + servidor web
make test
make lint
```

## Dados e atribuição

Dados: [Carris Metropolitana](https://www.carrismetropolitana.pt/) / TML, licença
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

O código está sob a licença [MIT](LICENSE).
