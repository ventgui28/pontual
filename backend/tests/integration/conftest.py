"""Real TimescaleDB and Redis in containers. Skipped without Docker, except in CI."""

import asyncio
import os
import time
from collections.abc import AsyncIterator, Iterator
from pathlib import Path

import asyncpg
import docker
import pytest
from alembic.config import Config
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from testcontainers.core.container import DockerContainer
from testcontainers.core.wait_strategies import LogMessageWaitStrategy

from alembic import command
from pontual.db.models import Base

BACKEND = Path(__file__).resolve().parents[2]
PASSWORD = "test-only"  # noqa: S105 - throwaway container


@pytest.fixture(scope="session")
def docker_available() -> None:
    try:
        docker.from_env().ping()
    except docker.errors.DockerException as error:
        if os.environ.get("CI"):
            raise
        pytest.skip(f"Docker is not available: {error}")


async def _wait_for_postgres(dsn: str, timeout_s: float = 120) -> None:
    deadline = time.monotonic() + timeout_s
    while True:
        try:
            connection = await asyncpg.connect(dsn)
        except (OSError, asyncpg.PostgresError):
            if time.monotonic() > deadline:
                raise
            await asyncio.sleep(1)
        else:
            await connection.close()
            return


@pytest.fixture(scope="session")
def database_url(docker_available: None) -> Iterator[str]:
    container = (
        DockerContainer("timescale/timescaledb-ha:pg16")
        .with_env("POSTGRES_PASSWORD", PASSWORD)
        .with_exposed_ports(5432)
    )
    with container:
        host, port = container.get_container_host_ip(), container.get_exposed_port(5432)
        address = f"postgres:{PASSWORD}@{host}:{port}/postgres"
        # Over TCP, so the temporary server used during initialisation is not mistaken for it.
        asyncio.run(_wait_for_postgres(f"postgresql://{address}"))
        yield f"postgresql+asyncpg://{address}"


@pytest.fixture(scope="session")
def redis_url(docker_available: None) -> Iterator[str]:
    container = (
        DockerContainer("redis:7-alpine")
        .with_exposed_ports(6379)
        .waiting_for(LogMessageWaitStrategy("Ready to accept connections"))
    )
    with container:
        host, port = container.get_container_host_ip(), container.get_exposed_port(6379)
        yield f"redis://{host}:{port}/0"


@pytest.fixture(scope="session")
def migrated_url(database_url: str) -> str:
    config = Config(BACKEND / "alembic.ini")
    config.set_main_option("sqlalchemy.url", database_url)
    # Up, down and up again, so that both directions run against a real database.
    command.upgrade(config, "head")
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    return database_url


@pytest.fixture
async def engine(migrated_url: str) -> AsyncIterator[AsyncEngine]:
    engine = create_async_engine(migrated_url)
    async with engine.begin() as connection:
        await connection.execute(text(f"TRUNCATE {', '.join(Base.metadata.tables)}"))
    yield engine
    await engine.dispose()


@pytest.fixture
async def redis(redis_url: str) -> AsyncIterator[Redis]:
    client = Redis.from_url(redis_url, decode_responses=True)
    await client.flushall()
    yield client
    await client.aclose()
