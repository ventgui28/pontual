"""Entry point: python -m pontual.gtfs downloads the feed and loads it if it changed."""

import asyncio
import sys

from sqlalchemy.ext.asyncio import create_async_engine

from pontual.carris.client import CarrisClient
from pontual.config import DatabaseSettings
from pontual.db.repository import Repository
from pontual.gtfs.refresh import DOWNLOAD_TIMEOUT, refresh, run_once
from pontual.observability.logs import configure_logging


async def run(settings: DatabaseSettings) -> bool:
    engine = create_async_engine(settings.database_url)
    try:
        async with CarrisClient.create_http(
            settings.carris_base_url, settings.carris_user_agent, timeout=DOWNLOAD_TIMEOUT
        ) as http:
            return await run_once(lambda: refresh(http, settings.database_url), Repository(engine))
    finally:
        await engine.dispose()


def main() -> None:
    configure_logging()
    if not asyncio.run(run(DatabaseSettings())):
        sys.exit(1)


if __name__ == "__main__":
    main()
