# 0008: estimativas e avisos pedidos à fonte quando alguém precisa

## Contexto

A fase B mostra a estimativa oficial de chegada e os avisos de serviço. A Carris Metropolitana
publica-os em `/v2/arrivals/by_stop/{id}` e `/v2/alerts`. Há mais de 12 000 paragens, por isso
recolher as chegadas de todas em contínuo não é praticável.

## Decisão

- A API do Pontual pede os dados à fonte quando um utilizador os consulta, com uma única
  tentativa e um tempo limite curto, atrás do circuit breaker.
- As respostas ficam em Redis: 20 s para chegadas, 120 s para avisos. As falhas ficam 10 s, para
  uma indisponibilidade não se transformar numa vaga de pedidos.
- As chegadas juntam-se ao horário pelo identificador da viagem, que coincide com o do GTFS.
- Para algumas paragens a fonte ainda usa o identificador antigo: as chegadas e os avisos são
  procurados pelo atual e pelos antigos (`stop_alias`), no máximo três pedidos por consulta.
- Se a fonte falhar, a resposta traz o horário previsto e diz que não há estimativas. Nunca se
  mostra um valor inventado.
- Uma estimativa a mais de duas horas do horário é ignorada.

## Consequências

- A carga na fonte depende das paragens consultadas, não do número de utilizadores.
- A primeira consulta de uma paragem pode demorar até ao tempo limite se a fonte estiver lenta.
- Os avisos não têm identificador na fonte; o Pontual deriva um do título e do período.
- Estes dados não são guardados. O cálculo de atrasos (fase D) continua a basear-se nas posições.
