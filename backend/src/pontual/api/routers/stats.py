"""Punctuality, from the aggregates. Groups with too few passages are left out."""

from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response
from sqlalchemy import text

from pontual.api import schemas
from pontual.api.cache import STATS_MAX_AGE, cached
from pontual.api.deps import PREFIX, ConnectionDep, ServicesDep
from pontual.api.problems import ProblemError
from pontual.gtfs.service_day import lisbon_date, service_day_start

router = APIRouter(prefix=f"{PREFIX}/stats", tags=["stats"])

# Fewer passages than this do not support a conclusion.
MIN_SAMPLES = 20
DEFAULT_DAYS = 7
MAX_DAYS = 400

_HOUR = "lpad(extract(hour FROM bucket AT TIME ZONE 'Europe/Lisbon')::text, 2, '0')"

From = Annotated[date | None, Query(alias="from")]
To = Annotated[date | None, Query()]


async def _stats(
    request: Request,
    connection: ConnectionDep,
    state: ServicesDep,
    first: date | None,
    last: date | None,
    key: str,
    source: str,
    time_column: str,
    where: str = "true",
    values: dict[str, str] | None = None,
) -> Response:
    """`key`, `source`, `time_column` and `where` are constants of this module, never input."""
    last = last or lisbon_date(state.now())
    first = first or last - timedelta(days=DEFAULT_DAYS - 1)
    if not timedelta(0) <= last - first <= timedelta(days=MAX_DAYS):
        raise ProblemError(422, "Intervalo de datas inválido.")
    query = text(
        f"SELECT {key} AS key, sum(n) AS n, sum(sum_delay_s) AS delay, "  # noqa: S608
        f"sum(n_on_time) AS on_time FROM {source} "
        f"WHERE {time_column} >= :start AND {time_column} < :end AND {where} "
        "GROUP BY 1 ORDER BY 1"
    )
    found = (
        await connection.execute(
            query,
            {
                "start": service_day_start(first),
                "end": service_day_start(last + timedelta(days=1)),
                **(values or {}),
            },
        )
    ).all()
    body = schemas.Stats(
        first=first,
        last=last,
        min_samples=MIN_SAMPLES,
        passages=sum(int(row.n) for row in found),
        rows=[
            schemas.StatRow(
                key=str(row.key),
                n=int(row.n),
                avg_delay_s=round(float(row.delay) / float(row.n)),
                pct_on_time=round(100 * float(row.on_time) / float(row.n), 1),
            )
            for row in found
            if row.n >= MIN_SAMPLES and row.key is not None
        ],
    )
    return cached(request, body, STATS_MAX_AGE)


@router.get("/lines", response_model=schemas.Stats)
async def by_line(
    request: Request,
    connection: ConnectionDep,
    state: ServicesDep,
    first: From = None,
    last: To = None,
) -> Response:
    return await _stats(
        request, connection, state, first, last, "line_id", "delay_daily_line", "day"
    )


@router.get("/days", response_model=schemas.Stats)
async def by_day(
    request: Request,
    connection: ConnectionDep,
    state: ServicesDep,
    first: From = None,
    last: To = None,
) -> Response:
    key = "(day AT TIME ZONE 'Europe/Lisbon')::date"
    return await _stats(request, connection, state, first, last, key, "delay_daily_line", "day")


@router.get("/hours", response_model=schemas.Stats)
async def by_hour(
    request: Request,
    connection: ConnectionDep,
    state: ServicesDep,
    first: From = None,
    last: To = None,
) -> Response:
    return await _stats(request, connection, state, first, last, _HOUR, "delay_hourly", "bucket")


@router.get("/municipalities", response_model=schemas.Stats)
async def by_municipality(
    request: Request,
    connection: ConnectionDep,
    state: ServicesDep,
    first: From = None,
    last: To = None,
) -> Response:
    source = "delay_hourly d JOIN stop s ON s.id = d.stop_id"
    return await _stats(request, connection, state, first, last, "s.municipality", source, "bucket")


@router.get("/lines/{line_id}/hourly", response_model=schemas.Stats)
async def line_by_hour(
    request: Request,
    line_id: str,
    connection: ConnectionDep,
    state: ServicesDep,
    first: From = None,
    last: To = None,
) -> Response:
    return await _stats(
        request,
        connection,
        state,
        first,
        last,
        _HOUR,
        "delay_hourly",
        "bucket",
        "line_id = :id",
        {"id": line_id},
    )


@router.get("/stops/{stop_id}/hourly", response_model=schemas.Stats)
async def stop_by_hour(
    request: Request,
    stop_id: str,
    connection: ConnectionDep,
    state: ServicesDep,
    first: From = None,
    last: To = None,
) -> Response:
    return await _stats(
        request,
        connection,
        state,
        first,
        last,
        _HOUR,
        "delay_hourly",
        "bucket",
        "stop_id = :id",
        {"id": stop_id},
    )
