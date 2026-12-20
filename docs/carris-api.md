# API da Carris Metropolitana (v2): o que foi confirmado

Verificado em 19 de dezembro de 2026. Base: `https://api.carrismetropolitana.pt/v2/`. Não pede chave.

Fontes: código em [carrismetropolitana/api](https://github.com/carrismetropolitana/api) (ramo `v2`),
respostas reais da API e o GTFS publicado. A página de documentação
(`docs.carrismetropolitana.pt/api`) redireciona para uma página sem conteúdo técnico.

## Endpoints

| Caminho | Devolve | `Cache-Control` |
| --- | --- | --- |
| `/vehicles` | JSON, lista de veículos | 5 s |
| `/vehicles.pb` | GTFS-RT Vehicle Positions (protobuf) | 5 s |
| `/alerts`, `/alerts.pb` | Alertas de serviço (JSON e GTFS-RT) | |
| `/gtfs` | GTFS estático (zip, ~58 MB; `stop_times.txt` tem ~560 MB descomprimido) | |
| `/lines`, `/routes`, `/stops` | Listas completas (`/stops` tem ~7 MB) | 1 h |
| `/patterns/{id}` | **Lista** com o padrão pedido (percurso, paragens, viagens) | |
| `/shapes/{id}` | GeoJSON e pontos; `extension` em metros | |
| `/arrivals/by_stop/{stop_id}` | Chegadas do dia; `stop_id` tem 6 dígitos | |
| `/arrivals/by_pattern/{id}` | Chegadas por padrão | |
| `/plans`, `/dates`, `/periods` | Planos e calendário | 1 h |

`/gtfs.zip` não existe (404). Não há TripUpdates em GTFS-RT.

## `/vehicles`

Campos: `agency_id`, `bearing`, `bikes_allowed`, `block_id`, `capacity_seated`, `capacity_standing`,
`capacity_total`, `contactless`, `current_status`, `direction_id`, `door_status`, `emission_class`,
`event_id`, `id`, `lat`, `license_plate`, `line_id`, `lon`, `make`, `model`, `occupancy_estimated`,
`occupancy_status`, `owner`, `pattern_id`, `propulsion`, `registration_date`, `route_id`,
`schedule_relationship`, `shift_id`, `speed`, `stop_id`, `timestamp`, `trip_id`,
`wheelchair_accessible`.

- `timestamp`: **milissegundos** Unix (confirmado com dados reais; o README indica um valor em segundos).
- `speed`: não documentado. Os valores observados (mediana 24, percentil 95 de 56) indicam **km/h**.
  O GTFS-RT define m/s, mas `vehicles.pb` repete o mesmo valor.
- `bearing`: graus (inferido).
- `id`: formato `[LA77N]1133`.
- Vários campos são fixos no código atual (`license_plate`, `make`, capacidades a `0`,
  `occupancy_status` sem dados, `door_status`), por isso não há ocupação.
- Há veículos com dados antigos: numa amostra, a idade mediana foi ~24 s e a máxima ~109 s.

## Identificadores (importante)

O GTFS e a API em tempo real usam prefixos; `/lines`, `/routes` e `/patterns` não.

| Veículo | No GTFS |
| --- | --- |
| `trip_id` `[PLANO][AGÊNCIA]1714_0_1_0600_...` | `trips.trip_id` (100% de correspondência na amostra) |
| `pattern_id` `[PLANO][AGÊNCIA]1714_0_1` | `trips.shape_id` (**não** `trips.pattern_id`) |
| `route_id` `[AGÊNCIA]1714_0` | `routes.route_id` |
| `line_id` `1714` | `routes.route_short_name` |
| `stop_id` | `stops.stop_id` **ou** um valor em `stops.legacy_ids` |

- Só cerca de metade dos `stop_id` dos veículos existe em `stops.stop_id`. Os restantes são IDs
  antigos (ex.: `030545` corresponde a `330545`). Também aparece `UNAVAILABLE_STOP_ID`.
- O GTFS contém mais do que um plano ao mesmo tempo (`plans.txt`), com validades diferentes.
- `shape_dist_traveled` (GTFS) **não tem uma unidade única**: depende do plano. No GTFS carregado em
  2026-12-20, `[0YAF4][LA77N]`, `[4MRT5][A2L1N]` e `[S3LWY][YA15B]` publicam em quilómetros e
  `[8DFZ3][BNA17]` em metros. O feed não declara a unidade, por isso é inferida no carregamento (ver
  o ADR 0007). O `distance` de `/patterns`, que não usamos, foi observado em quilómetros.
- Há horários até `30:45:00` (dia de serviço depois da meia-noite).

## Limites, termos e licença

- Limites de pedidos: **não documentados**. Não há cabeçalhos de rate limit nas respostas.
- Licença dos dados: CC BY 4.0, segundo a especificação do projeto; não a encontrámos declarada no
  repositório da API.
- O pacote de tipos `@carrismetropolitana/api-types` tem licença AGPL-3.0; não o usamos, para o
  projeto poder ser MIT.
