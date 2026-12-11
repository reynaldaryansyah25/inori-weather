from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator

Period = Literal["24h", "7d", "30d"]
Role = Literal["admin", "viewer"]
Zone = Literal["Asia/Jakarta", "Asia/Tokyo", "UTC"]
Units = Literal["metric", "imperial"]
Source = Literal["mock", "ecowitt"]


Metric = Literal[
    "temperature",
    "humidity",
    "dew",
    "indoor",
    "indoorHumidity",
    "wind",
    "gust",
    "direction",
    "rain",
    "rate",
    "pressure",
    "absolute",
    "solar",
    "uv",
]


class Observation(BaseModel):
    at: int  # Unix seconds, UTC
    values: dict[Metric, float | None]


class Current(Observation):
    measured_at: dict[Metric, int]


class History(BaseModel):
    source: Source
    period: Period
    interval_minutes: int
    rows: list[Observation]


class StationStatus(BaseModel):
    source: Source
    state: Literal["fresh", "stale", "empty", "error"]
    observed_at: int | None
    last_attempt: int | None
    poll_seconds: int
    message: str | None


class Snapshot(BaseModel):
    reading: Current | None
    status: StationStatus


class Profile(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    role: Role = "viewer"
    is_active: bool = True
    timezone: Zone = "Asia/Jakarta"
    units: Units = "metric"


class Login(BaseModel):
    email: EmailStr
    password: SecretStr


class NewUser(Login):
    full_name: str = Field(min_length=1, max_length=100)
    role: Role = "viewer"

    @field_validator("password")
    @classmethod
    def password_length(cls, value: SecretStr) -> SecretStr:
        if not 10 <= len(value.get_secret_value()) <= 128:
            raise ValueError("Use a password of 10–128 characters")
        return value

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Enter a name")
        return value.strip()


class UserPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Role | None = None
    is_active: bool | None = None
    timezone: Zone | None = None
    units: Units | None = None
