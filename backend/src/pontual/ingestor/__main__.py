"""Entry point: python -m pontual.ingestor [--duration-s N]."""

import argparse
import asyncio
import logging
import signal
import sys
from contextlib import suppress

from prometheus_client import start_http_server
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import create_async_engine

from pontual.carris.client import CarrisClient
from pontual.config import IngestorSettings
from pontual.db.repository import Repository
from pontual.gtfs import refresh as gtfs
from pontual.ingestor.service import Ingestor
from pontual.ingestor.snapshot import Snapshot
from pontual.observability.logs import configure_logging

logger = logging.getLogger("pontual.ingestor")


async def run(settings: IngestorSettings, duration_s: float | None) -> None:
    stop = asyncio.Event()
    if sys.platform != "win32":
        loop = asyncio.get_running_loop()
        for signum in (signal.SIGINT, signal.SIGTERM):
            loop.add_signal_handler(signum, stop.set)

    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    redis = Redis.from_url(settings.redis_url, socket_timeout=5, socket_connect_timeout=5)
    try:
        async with CarrisClient.create_http(
            settings.carris_base_url, settings.carris_user_agent
        ) as http:
            ingestor = Ingestor(CarrisClient(http), Repository(engine), Snapshot(redis))
            logger.info("polling every %.0f s", settings.poll_interval_s)
            async with CarrisClient.create_http(
                settings.carris_base_url,
                settings.carris_user_agent,
                timeout=gtfs.DOWNLOAD_TIMEOUT,
            ) as downloads:
                daily = asyncio.create_task(
                    gtfs.schedule(
                        lambda: gtfs.refresh(downloads, settings.database_url),
                        Repository(engine),
                        stop,
                    )
                )
                try:
                    await ingestor.run(settings.poll_interval_s, stop, duration_s)
                finally:
                    daily.cancel()
                    with suppress(asyncio.CancelledError):
                        await daily
    finally:
        await redis.aclose()
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Pontual vehicle position ingestor")
    parser.add_argument("--duration-s", type=float, help="stop after this many seconds")
    args = parser.parse_args()

    configure_logging()
    settings = IngestorSettings()
    start_http_server(settings.metrics_port, addr=settings.metrics_host)
    try:
        asyncio.run(run(settings, args.duration_s))
    except KeyboardInterrupt:
        logger.info("stopped")


if __name__ == "__main__":
    main()
