from typing import Annotated

from fastapi import APIRouter, Query, Request, Response

from pontual.api import queries, schemas
from pontual.api.cache import ARRIVALS_MAX_AGE, STATIC_MAX_AGE, cached
from pontual.api.deps import PREFIX, ConnectionDep, ServicesDep
from pontual.api.problems import ProblemError

# The prefix is set here, not on inclusion, so that metrics see the full route path.
router = APIRouter(prefix=PREFIX, tags=["stops"])

Bbox = tuple[float, float, float, float]


def parse_bbox(value: str) -> Bbox:
    """ "west,south,east,north" in degrees."""
    try:
        west, south, east, north = (float(part) for part in value.split(","))
    except ValueError:
        raise ProblemError(422, "bbox tem de ser oeste,sul,este,norte.") from None
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ProblemError(422, "bbox fora dos limites ou com os lados trocados.")
    return west, south, east, north


@router.get("/stops", response_model=list[schemas.Stop])
async def list_stops(
    request: Request,
    connection: ConnectionDep,
    bbox: str | None = None,
    q: Annotated[str | None, Query(min_length=2, max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> Response:
    if bbox is None and q is None:
        raise ProblemError(422, "Indica bbox ou q.")
    area = None if bbox is None else parse_bbox(bbox)
    found = await queries.stops(connection, area, q, limit)
    return cached(request, list(found), STATIC_MAX_AGE)


async def _require_stop(connection: ConnectionDep, stop_id: str) -> schemas.Stop:
    stop = await queries.find_stop(connection, stop_id)
    if stop is None:
        raise ProblemError(404, f"A paragem {stop_id} não existe.")
    return stop


@router.get("/stops/{stop_id}", response_model=schemas.StopDetail)
async def get_stop(
    request: Request, stop_id: str, connection: ConnectionDep, state: ServicesDep
) -> Response:
    stop = await _require_stop(connection, stop_id)
    lines = await queries.lines_of_stop(connection, stop.id, state.now())
    detail = schemas.StopDetail(**stop.model_dump(), lines=lines)
    return cached(request, detail, STATIC_MAX_AGE)


@router.get("/stops/{stop_id}/arrivals", response_model=schemas.Arrivals)
async def get_arrivals(
    request: Request,
    stop_id: str,
    connection: ConnectionDep,
    state: ServicesDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> Response:
    """Scheduled times only; predictions come later."""
    stop = await _require_stop(connection, stop_id)
    now = state.now()
    found = await queries.arrivals(connection, stop.id, now, limit)
    body = schemas.Arrivals(generated_at=now, stop_id=stop.id, arrivals=found)
    return cached(request, body, ARRIVALS_MAX_AGE)
