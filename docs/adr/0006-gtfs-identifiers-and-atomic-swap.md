# 0006: identificadores do GTFS e troca atómica das tabelas

Data: 19 de dezembro de 2026. Estado: aceite.

## Contexto

O GTFS da Carris Metropolitana substitui-se por inteiro e os dados em tempo real usam
identificadores que não coincidem à letra com os do GTFS (ver [carris-api.md](../carris-api.md)).

## Decisões

- **Percurso (`pattern.id`) = `trips.shape_id`**, com o plano incluído (`[PLANO][AGÊNCIA]1714_0_1`).
  É o `pattern_id` que os veículos enviam, por isso ligam-se sem conversões.
- **Linha (`line.id`) = `route_short_name`**, igual ao `line_id` dos veículos.
- Carregam-se **todos os planos**. A API mostra percursos com viagens entre ontem e daqui a 7 dias;
  se dois planos tiverem o mesmo percurso, mostra o que está primeiro em uso.
- Os identificadores antigos de paragem ficam em `stop_alias`; a API aceita uns e outros.
- Os percursos e as respetivas paragens saem da viagem com mais paragens de cada percurso.
- **Troca atómica:** as tabelas novas são criadas no esquema `gtfs_staging`, com as restrições e
  índices copiados das atuais (as migrações continuam a ser a única definição), e passam para
  `public` na mesma transação. Quem está a ler vê os dados antigos até ao fim; se algo falhar,
  ficam os antigos. Por isso não há chaves estrangeiras entre estas tabelas.

## Consequências

Medido com o GTFS de 19 de dezembro de 2026, num portátil:

- 6 979 255 horas em paragem (`stop_time`), carregadas em cerca de 70 segundos (com download).
- Base de dados com 1,1 GB, dos quais 1,06 GB são `stop_time`.
- Durante um carregamento coexistem a cópia antiga, a nova e tabelas temporárias: é preciso
  reservar pelo menos 3 GB livres. A ter em conta no dimensionamento da VM (Fase 3).
