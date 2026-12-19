"""Prometheus metrics (docs/spec.md, "Observabilidade")."""

from prometheus_client import Counter, Gauge, Histogram

INGEST_RECORDS = Counter("ingest_records_total", "Vehicle records, by outcome", ["result"])
INGEST_DURATION = Histogram("ingest_duration_seconds", "Duration of one ingestion cycle")
UPSTREAM_ERRORS = Counter("upstream_errors_total", "Failed calls to the external API", ["kind"])
LAST_INGEST = Gauge("last_ingest_timestamp", "Unix time of the last successful ingestion")
HTTP_DURATION = Histogram(
    "http_request_duration_seconds", "API latency", ["method", "route", "status"]
)
