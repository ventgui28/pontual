from fastapi import APIRouter, Request, Response

from pontual.api import live, queries, schemas
from pontual.api.cache import VEHICLES_MAX_AGE, cached
from pontual.api.deps import PREFIX, ConnectionDep, ServicesDep

# The prefix is set here, not on inclusion, so that metrics see the full route path.
router = APIRouter(prefix=PREFIX, tags=["vehicles"])


@router.get("/vehicles", response_model=schemas.Vehicles)
async def list_vehicles(
    request: Request, connection: ConnectionDep, state: ServicesDep, line_id: str | None = None
) -> Response:
    every = await live.vehicles(state.redis)
    now = state.now()
    newest = max((v.observed_at for v in every), default=None)
    if newest is None:
        newest = await queries.last_ingest(connection)
    wanted = [v for v in every if line_id is None or v.line_id == line_id]
    names = await queries.headsigns(connection, {v.pattern_id for v in wanted if v.pattern_id})
    body = schemas.Vehicles(
        generated_at=now,
        data_age_s=live.age_s(now, newest),
        vehicles=[v.model_copy(update={"headsign": names.get(v.pattern_id or "")}) for v in wanted],
    )
    return cached(request, body, VEHICLES_MAX_AGE)
