"""What the routes need from the application."""

from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Annotated, cast

from fastapi import Depends, Request
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from pontual.api.upstream import Upstream

PREFIX = "/api/v1"


@dataclass(frozen=True)
class Services:
    engine: AsyncEngine
    redis: Redis
    now: Callable[[], datetime]
    upstream: Upstream


def services(request: Request) -> Services:
    return cast(Services, request.app.state.services)


ServicesDep = Annotated[Services, Depends(services)]


async def connection(state: ServicesDep) -> AsyncIterator[AsyncConnection]:
    async with state.engine.connect() as open_connection:
        yield open_connection


ConnectionDep = Annotated[AsyncConnection, Depends(connection)]
