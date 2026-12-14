from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Config(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env", extra="ignore"
    )
    ecowitt_application_key: SecretStr = SecretStr("")
    ecowitt_api_key: SecretStr = SecretStr("")
    ecowitt_mac: SecretStr = SecretStr("")
    ecowitt_base_url: str = "https://api.ecowitt.net/api/v3"
    ecowitt_poll_interval: int = Field(5, ge=5, le=3600)
    database_host: str = "db"
    database_name: str = "inori_weather"
    database_user: str = "inori_app"
    database_password: SecretStr = SecretStr("")
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: SecretStr = SecretStr("")
    session_hours: int = Field(12, ge=1, le=168)
    session_cookie_secure: bool = True
