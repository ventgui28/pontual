from datetime import timedelta

from fastapi import APIRouter, Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from sqlalchemy import text

from pontual.api import live, queries, schemas
from pontual.api.deps import PREFIX, ConnectionDep, ServicesDep
from pontual.api.problems import ProblemError

# The prefix is set here, not on inclusion, so that metrics see the full route path.
router = APIRouter(prefix=PREFIX, tags=["status"])
# Outside /api/v1: for the orchestrator and Prometheus, not for the public.
internal = APIRouter(tags=["health"])

FRESH = timedelta(minutes=2)


@router.get("/status")
async def get_status(connection: ConnectionDep, state: ServicesDep) -> schemas.Status:
    last = await queries.last_ingest(connection)
    return schemas.Status(
        last_ingest_at=last,
        data_age_s=live.age_s(state.now(), last),
        active_vehicles=len(await live.vehicles(state.redis)),
        gtfs=await queries.feed(connection),
    )


@internal.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@internal.get("/readyz")
async def readyz(connection: ConnectionDep, state: ServicesDep) -> dict[str, str]:
    await connection.execute(text("SELECT 1"))
    await state.redis.ping()
    last = await queries.last_ingest(connection)
    if last is None or state.now() - last > FRESH:
        raise ProblemError(503, "Sem ingestão há mais de 2 minutos.")
    return {"status": "ok"}


@internal.get("/metrics", include_in_schema=False)
async def metrics() -> Response:
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)
