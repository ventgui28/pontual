from typing import Annotated

from fastapi import APIRouter, Query, Request, Response

from pontual.api import queries, schemas
from pontual.api.cache import ALERTS_MAX_AGE, cached
from pontual.api.deps import PREFIX, ConnectionDep, ServicesDep
from pontual.carris.models import parse_alerts

router = APIRouter(prefix=PREFIX, tags=["alerts"])

Ids = Annotated[list[str] | None, Query(max_length=50)]


@router.get("/alerts", response_model=schemas.Alerts)
async def list_alerts(
    request: Request,
    connection: ConnectionDep,
    state: ServicesDep,
    line_id: Ids = None,
    stop_id: Ids = None,
) -> Response:
    """Alerts in force now; with identifiers, those that mention any of them."""
    payload = await state.upstream.alerts()
    now = state.now()
    lines, stops = set(line_id or ()), set(stop_id or ())
    if stops:
        stops.update(await queries.old_stop_ids(connection, list(stops)))
    found = [
        schemas.Alert(
            id=a.id,
            header=a.header,
            description=a.description,
            effect=a.effect,
            line_ids=list(a.line_ids),
            stop_ids=list(a.stop_ids),
        )
        for a in parse_alerts(payload or [])
        if a.active(now)
        and (not (lines or stops) or lines & set(a.line_ids) or stops & set(a.stop_ids))
    ]
    body = schemas.Alerts(available=payload is not None, alerts=found)
    return cached(request, body, ALERTS_MAX_AGE)
