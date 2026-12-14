from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)

Period = Literal["24h", "7d", "30d"]
Role = Literal["admin", "viewer"]
Zone = Literal["Asia/Jakarta", "Asia/Tokyo", "UTC"]
Units = Literal["metric", "imperial"]
Language = Literal["en", "id", "ja"]
Source = Literal["ecowitt"]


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
    live_from: int | None = None
    archive_error: str | None = None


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
    history_revision: int = 0


class Profile(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    role: Role = "viewer"
    is_active: bool = True
    timezone: Zone = "Asia/Jakarta"
    units: Units = "metric"
    language: Language = "en"


class Login(BaseModel):
    email: EmailStr
    password: SecretStr = Field(min_length=1, max_length=128)


class NewUser(Login):
    full_name: str = Field(min_length=1, max_length=100)
    role: Role = "viewer"

    @model_validator(mode="after")
    def validate_password(self):
        password = self.password.get_secret_value()
        if len(password) < 12 or password.strip().casefold() == self.email.casefold():
            raise ValueError(
                "Use at least 12 characters and a password different from the email."
            )
        return self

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
    language: Language | None = None
