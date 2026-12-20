"""Cache-Control and ETag."""

import hashlib

from fastapi import Request, Response
from pydantic import BaseModel, TypeAdapter

STATIC_MAX_AGE = 3600
ARRIVALS_MAX_AGE = 15
VEHICLES_MAX_AGE = 5
ALERTS_MAX_AGE = 60
STATS_MAX_AGE = 600


def _matches(header: str | None, etag: str) -> bool:
    if header is None:
        return False
    tags = {tag.strip().removeprefix("W/") for tag in header.split(",")}
    return "*" in tags or etag in tags


def cached(request: Request, content: BaseModel | list[BaseModel], max_age: int) -> Response:
    """The JSON response, or 304 if the client already has it."""
    if isinstance(content, BaseModel):
        body = content.model_dump_json().encode()
    else:
        body = TypeAdapter(list[BaseModel]).dump_json(content, serialize_as_any=True)
    etag = f'"{hashlib.sha256(body).hexdigest()[:32]}"'
    headers = {"Cache-Control": f"public, max-age={max_age}", "ETag": etag}
    if _matches(request.headers.get("if-none-match"), etag):
        return Response(status_code=304, headers=headers)
    return Response(body, media_type="application/json", headers=headers)
