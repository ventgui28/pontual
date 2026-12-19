"""Alembic environment. The URL comes from the config (tests) or from DATABASE_URL."""

import asyncio

from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

from alembic import context
from pontual.config import DatabaseSettings
from pontual.db.models import Base


def _database_url() -> str:
    url = context.config.get_main_option("sqlalchemy.url")
    return url or DatabaseSettings().database_url


def _run(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


async def _main() -> None:
    engine = create_async_engine(_database_url())
    async with engine.connect() as connection:
        await connection.run_sync(_run)
    await engine.dispose()


asyncio.run(_main())
