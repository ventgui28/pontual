# Fixtures

Amostras reais reduzidas, gravadas com `uv run python scripts/record_fixtures.py`.

- `gtfs.zip`: até 3 linhas do GTFS, com pelo menos uma viagem depois da meia-noite.
- `vehicles.json`: 50 veículos de `/v2/vehicles`. Os primeiros pertencem a viagens do `gtfs.zip`;
  os restantes são de outras linhas.
- `arrivals.json`: até 10 chegadas de `/v2/arrivals/by_stop`, com estimativas oficiais.
- `alerts.json`: 6 avisos de `/v2/alerts`.

Dados: Carris Metropolitana / TML, licença CC BY 4.0.
