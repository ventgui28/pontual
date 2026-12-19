from fastapi import APIRouter, Request, Response

from pontual.api import queries, schemas
from pontual.api.cache import STATIC_MAX_AGE, cached
from pontual.api.deps import PREFIX, ConnectionDep, ServicesDep
from pontual.api.problems import ProblemError

# The prefix is set here, not on inclusion, so that metrics see the full route path.
router = APIRouter(prefix=PREFIX, tags=["lines"])


@router.get("/lines", response_model=list[schemas.Line])
async def list_lines(request: Request, connection: ConnectionDep) -> Response:
    return cached(request, list(await queries.lines(connection)), STATIC_MAX_AGE)


@router.get("/lines/{line_id}", response_model=schemas.LineDetail)
async def get_line(
    request: Request, line_id: str, connection: ConnectionDep, state: ServicesDep
) -> Response:
    line = await queries.line(connection, line_id, state.now())
    if line is None:
        raise ProblemError(404, f"A linha {line_id} não existe.")
    return cached(request, line, STATIC_MAX_AGE)
