# 0001. PostgreSQL com PostGIS e TimescaleDB

Data: 2026-12-19. Estado: aceite.

## Contexto

O Pontual guarda uma série temporal de posições (muitas escritas, retenção curta), dados
geoespaciais (paragens e percursos) e horários relacionais (GTFS), que têm de ser cruzados.
Tudo corre numa única VM pequena.

## Decisão

Uma só base de dados: PostgreSQL 16 com PostGIS (geometria) e TimescaleDB (hypertables,
compressão, retenção e, mais tarde, agregados contínuos).

## Alternativas

- Base de séries temporais dedicada (InfluxDB, por exemplo) ao lado do PostgreSQL: mais um
  serviço para operar e cruzamentos com o GTFS feitos na aplicação.
- PostgreSQL sem TimescaleDB: partições, compressão e retenção teriam de ser feitas à mão.

## Consequências

- Uma única coisa para fazer backup, migrar e monitorizar.
- O esquema depende de funções do TimescaleDB, por isso os testes usam um contentor real.
- A compressão e as políticas exigem a edição Community (licença Timescale), que permite este uso.
