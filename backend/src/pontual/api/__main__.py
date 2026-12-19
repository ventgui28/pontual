"""Entry point: python -m pontual.api."""

import uvicorn

from pontual.api.app import create_app
from pontual.config import ApiSettings
from pontual.observability.logs import configure_logging


def main() -> None:
    configure_logging()
    settings = ApiSettings()
    uvicorn.run(
        create_app(settings), host=settings.api_host, port=settings.api_port, log_config=None
    )


if __name__ == "__main__":
    main()
