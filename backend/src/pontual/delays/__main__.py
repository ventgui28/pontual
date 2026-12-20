"""Entry point: python -m pontual.delays"""

import asyncio
import logging
import signal
import sys

from sqlalchemy.ext.asyncio import create_async_engine

from pontual.config import DatabaseSettings
from pontual.delays import worker
from pontual.observability.logs import configure_logging

logger = logging.getLogger("pontual.delays")


async def run(settings: DatabaseSettings) -> None:
    stop = asyncio.Event()
    if sys.platform != "win32":
        loop = asyncio.get_running_loop()
        for signum in (signal.SIGINT, signal.SIGTERM):
            loop.add_signal_handler(signum, stop.set)
    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    try:
        await worker.run(engine, stop)
    finally:
        await engine.dispose()


def main() -> None:
    configure_logging()
    try:
        asyncio.run(run(DatabaseSettings()))
    except KeyboardInterrupt:
        logger.info("stopped")


if __name__ == "__main__":
    main()
