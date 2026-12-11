from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Config(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env", extra="ignore"
    )
    weather_provider: Literal["mock", "ecowitt"] = "mock"
    ecowitt_application_key: SecretStr = SecretStr("")
    ecowitt_api_key: SecretStr = SecretStr("")
    ecowitt_mac: SecretStr = SecretStr("")
    ecowitt_base_url: str = ""
    ecowitt_poll_interval: int = Field(60, ge=5, le=3600)
    supabase_url: str = ""
    supabase_service_role_key: SecretStr = SecretStr("")
