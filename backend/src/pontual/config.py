"""Application settings, read from environment variables and the optional .env file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    carris_base_url: str = "https://api.carrismetropolitana.pt/v2"
    carris_user_agent: str = "Pontual/0.1 (+https://github.com/ventgui28/pontual)"
