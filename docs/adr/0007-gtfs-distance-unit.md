# ADR 0007 — Unidade do `shape_dist_traveled` inferida pela shape

Estado: aceite (2026-12-20).

## Contexto

O GTFS deixa a unidade de `shape_dist_traveled` ao critério de quem publica e não a declara. O feed
da Carris Metropolitana junta planos de várias agências, uns em quilómetros e um em metros. Assumir
quilómetros dava distâncias 1000 vezes maiores (cerca de 25 000 km na linha 2713).

## Decisão

No carregamento, a unidade é decidida para cada padrão, comparando a maior distância publicada com o
comprimento da shape (`ST_Length` em `geography`). A razão anda perto de 0,001 em quilómetros e de 1
em metros; abaixo de √0,001 ≈ 0,032 multiplica-se por 1000. `dist_traveled_m` fica sempre em metros.

## Alternativas

- Uma unidade fixa por agência ou plano: os identificadores dos planos mudam e uma agência pode
  mudar de unidade sem aviso.
- Ignorar o valor publicado e projetar as paragens na shape: é ambíguo em percursos circulares ou
  que passam duas vezes no mesmo local.

## Consequências

- Pressupõe que a unidade é quilómetros ou metros; outra (milhas, por exemplo) seria mal convertida.
- Só corrige os dados quando são carregados. Como o mesmo ficheiro não é recarregado (o hash não
  muda), uma base de dados já preenchida precisa de o forçar.
