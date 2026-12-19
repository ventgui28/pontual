"""Application settings, read from environment variables and the optional .env file."""

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    carris_base_url: str = "https://api.carrismetropolitana.pt/v2"
    carris_user_agent: str = "Pontual/0.1 (+https://github.com/ventgui28/pontual)"


class DatabaseSettings(Settings):
    """Settings for anything that touches Postgres. No default: the URL holds a password."""

    database_url: str


class IngestorSettings(DatabaseSettings):
    redis_url: str
    poll_interval_s: float = Field(default=10.0, gt=0)
    metrics_host: str = "127.0.0.1"
    metrics_port: int = 9101


class ApiSettings(DatabaseSettings):
    redis_url: str
    api_host: str = "127.0.0.1"
    api_port: int = 8000
    rate_limit_per_minute: int = Field(default=120, gt=0)
    # Comma separated; only needed when the web app is served from another origin.
    cors_origins: str = ""
