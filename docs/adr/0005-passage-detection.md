# 0005: deteção de passagens nas paragens

## Contexto

A fonte dá posições dos autocarros, não a hora a que passam em cada paragem. Essa hora tem de ser
deduzida.

## Decisão

- A cada 30 s, o `delay-worker` lê as posições dos últimos 10 minutos.
- Cada posição é projetada no percurso da viagem, em coordenadas métricas (EPSG:3763). Posições a
  mais de 100 m do percurso são ignoradas.
- Descartam-se saltos de GPS (mais de 120 km/h) e recuos de mais de 50 m.
- A hora de passagem é interpolada entre as duas posições à volta da paragem. Não se interpola por
  cima de silêncios de mais de 5 minutos.
- Na primeira paragem conta a saída (30 m percorridos), não a espera no terminal.
- O dia de serviço é aquele cujo horário fica mais perto; a mais de uma hora não se associa.
- Guarda-se a primeira hora calculada para cada viagem, paragem e **hora programada**. A
  especificação propunha só viagem e paragem, mas a mesma viagem repete-se todos os dias.
- A horas: entre 1 minuto adiantado e 5 minutos atrasado. As estatísticas só mostram grupos com
  pelo menos 20 passagens.

## Consequências e limitações

- A precisão depende da frequência das posições; são valores aproximados.
- Em percursos circulares, o fim pode ser confundido com o início e a última paragem perde-se.
- Sem `trip_id` válido não há passagem.
- O critério de "a horas" está escrito na migração dos agregados; mudá-lo exige outra migração.
- Os percentis ficam nos agregados horários, mas a API não os combina entre horas (não se podem
  somar percentis).
