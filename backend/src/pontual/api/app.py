"""The read-only HTTP API."""

import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from datetime import UTC, datetime

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import create_async_engine

from pontual.api import problems, ratelimit
from pontual.api.deps import PREFIX, Services
from pontual.api.routers import alerts, lines, stats, status, stops, vehicles
from pontual.api.upstream import Upstream
from pontual.carris.client import CarrisClient
from pontual.config import ApiSettings
from pontual.observability.metrics import HTTP_DURATION

CallNext = Callable[[Request], Awaitable[Response]]


def utcnow() -> datetime:
    return datetime.now(UTC)


# A person is waiting for the answer: one quick try, and the timetable is there anyway.
UPSTREAM_TIMEOUT = httpx.Timeout(4.0, connect=2.0)


def create_app(
    settings: ApiSettings,
    *,
    now: Callable[[], datetime] = utcnow,
    transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    """`transport` replaces the network for the upstream API, in tests."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        engine = create_async_engine(settings.database_url, pool_pre_ping=True)
        redis = Redis.from_url(
            settings.redis_url, decode_responses=True, socket_timeout=5, socket_connect_timeout=5
        )
        http = httpx.AsyncClient(
            base_url=settings.carris_base_url,
            headers={"User-Agent": settings.carris_user_agent},
            timeout=UPSTREAM_TIMEOUT,
            transport=transport,
        )
        upstream = Upstream(CarrisClient(http, max_attempts=1), redis)
        app.state.services = Services(engine, redis, now, upstream)
        try:
            yield
        finally:
            await http.aclose()
            await redis.aclose()
            await engine.dispose()

    app = FastAPI(
        title="Pontual",
        description="Autocarros da Carris Metropolitana. Dados: Carris Metropolitana / TML, "
        "licença CC BY 4.0.",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
        lifespan=lifespan,
    )
    problems.install(app)
    for router in (
        lines.router,
        stops.router,
        vehicles.router,
        status.router,
        alerts.router,
        stats.router,
    ):
        app.include_router(router)
    app.include_router(status.internal)

    @app.middleware("http")
    async def limit(request: Request, call_next: CallNext) -> Response:
        if request.url.path.startswith(f"{PREFIX}/"):
            client = request.client.host if request.client else "unknown"
            services: Services = request.app.state.services
            wait = await ratelimit.retry_after(
                services.redis, client, settings.rate_limit_per_minute
            )
            if wait is not None:
                return problems.problem_response(
                    request,
                    429,
                    "Demasiados pedidos. Tenta mais tarde.",
                    {"Retry-After": str(wait)},
                )
        return await call_next(request)

    @app.middleware("http")
    async def measure(request: Request, call_next: CallNext) -> Response:
        start = time.perf_counter()
        response = await call_next(request)
        route = request.scope.get("route")
        HTTP_DURATION.labels(
            method=request.method,
            route=getattr(route, "path", "unmatched"),
            status=response.status_code,
        ).observe(time.perf_counter() - start)
        return response

    if origins := [o.strip() for o in settings.cors_origins.split(",") if o.strip()]:
        app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET"])
    return app
