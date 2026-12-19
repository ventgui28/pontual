# 0003. Retenção de 7 dias e agregados

Data: 2026-12-19. Estado: aceite.

## Contexto

As posições chegam a cada poucos segundos e a base de dados vive numa VM gratuita. O valor de longo
prazo está nos atrasos agregados, não em cada ponto GPS.

## Decisão

- `vehicle_position`: hypertable com chunks de 1 dia, compressão após 1 dia (segmentada por
  `vehicle_id`) e retenção de 7 dias.
- `ingest_run`: retenção de 30 dias.
- O que fica para sempre são os agregados de atrasos (Fase 5), calculados a partir das passagens
  por paragem (Fase 4).
- O intervalo de recolha mantém-se em 10 s.

## Medições

Ingestor contra a API real, 30 minutos num sábado à noite (19 dez 2026, 22:49–23:19 UTC):

| Medida | Valor |
| --- | --- |
| Ciclos | 180, todos sem erros |
| Linhas em `vehicle_position` | 23 591 |
| Veículos diferentes (ativos no fim) | 284 (208) |
| Tamanho com índices, sem compressão | 5,3 MB (~236 bytes por linha) |
| Tamanho depois de `compress_chunk` | 984 kB (5,7 vezes menor) |
| Intervalo mediano entre observações do mesmo veículo | 15 s |

## Estimativas

São extrapolações de uma amostra curta e fora de ponta.

| Cenário | Linhas por dia | Sem compressão | Total retido |
| --- | --- | --- | --- |
| Ritmo medido, 24 h | ~1,1 milhões | ~260 MB/dia | ~0,8 GB |
| Pior caso: 1000 veículos 24 h | ~3,9 milhões | ~0,9 GB/dia | ~3 GB |

O total retido conta com 2 dias sem comprimir (o atual e o anterior) e 6 comprimidos, porque a
retenção apaga chunks inteiros. Os 1000 veículos são a estimativa da especificação, ainda não
observada. Ambos os cenários ficam abaixo do limite de 10 GB.

## Consequências

- Não é possível recalcular atrasos para além de 7 dias: um erro no método só se corrige a partir
  daí.
- Repetir a medição numa hora de ponta de um dia útil depois do deploy.
