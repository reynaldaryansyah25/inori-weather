import asyncio
import math
import time
from datetime import UTC, datetime

import httpx

from .config import Config
from .models import Current, History, Observation, Period, Source

CHANNELS = {
    "temperature": ("outdoor", "temperature"),
    "humidity": ("outdoor", "humidity"),
    "dew": ("outdoor", "dew_point"),
    "indoor": ("indoor", "temperature"),
    "indoorHumidity": ("indoor", "humidity"),
    "wind": ("wind", "wind_speed"),
    "gust": ("wind", "wind_gust"),
    "direction": ("wind", "wind_direction"),
    "rain": ("rainfall", "daily"),
    "rate": ("rainfall", "rain_rate"),
    "pressure": ("pressure", "relative"),
    "absolute": ("pressure", "absolute"),
    "solar": ("solar_and_uvi", "solar"),
    "uv": ("solar_and_uvi", "uvi"),
}
RANGES = {"24h": (1, 5, "5min"), "7d": (7, 30, "30min"), "30d": (30, 240, "4hour")}


class WeatherError(Exception):
    """Safe message suitable for display without request URLs or credentials."""


def number(raw: object) -> float | None:
    try:
        value = float(str(raw))
    except (ValueError, OverflowError):
        return None
    return value if math.isfinite(value) else None


def timestamp(raw: object) -> int | None:
    value = number(raw)
    return int(value) if value is not None and 0 < value < 253402300800 else None


def fields(data: dict):
    for key, (group, field) in CHANNELS.items():
        section = data.get(group)
        item = section.get(field) if isinstance(section, dict) else None
        if isinstance(item, dict):
            yield key, item


def current_reading(data: dict) -> Current:
    values = {}
    times = {}
    for key, field in fields(data):
        at = timestamp(field.get("time"))
        value = number(field.get("value"))
        if at and value is not None:
            times[key] = at
            values[key] = value
    if not times:
        raise WeatherError("No valid sensor observation received.")
    return Current(at=max(times.values()), measured_at=times, values=values)


def historical_rows(
    data: dict, period: Period, minutes: int, source: Source = "ecowitt"
) -> History:
    observations: dict[int, dict[str, float | None]] = {}
    for key, field in fields(data):
        series = field.get("list", {})
        if not isinstance(series, dict):
            raise WeatherError("Invalid history response.")
        for raw_time, value in series.items():
            at = timestamp(raw_time)
            if at:
                observations.setdefault(at, {})[key] = number(value)
    rows = [Observation(at=at, values=observations[at]) for at in sorted(observations)]
    return History(source=source, period=period, interval_minutes=minutes, rows=rows)


class EcowittClient:
    def __init__(self, config: Config, http: httpx.AsyncClient):
        self.config = config
        self.http = http
        self.lock = asyncio.Lock()
        self.next_request = 0.0

    async def fetch(self, endpoint: str, **params: str) -> dict:
        cfg = self.config
        keys = {
            "application_key": cfg.ecowitt_application_key.get_secret_value(),
            "api_key": cfg.ecowitt_api_key.get_secret_value(),
            "mac": cfg.ecowitt_mac.get_secret_value(),
        }
        if not all(keys.values()):
            raise WeatherError("Ecowitt credentials are incomplete.")
        if not cfg.ecowitt_base_url.startswith("https://"):
            raise WeatherError("Ecowitt requires an HTTPS endpoint.")
        query = {
            **keys,
            "temp_unitid": 1,
            "pressure_unitid": 3,
            "wind_speed_unitid": 7,
            "rainfall_unitid": 12,
            "solar_irradiance_unitid": 16,
            **params,
        }
        async with self.lock:
            await asyncio.sleep(max(0.0, self.next_request - time.monotonic()))
            self.next_request = time.monotonic() + 1.05
            try:
                response = await self.http.get(
                    f"{cfg.ecowitt_base_url.rstrip('/')}/device/{endpoint}",
                    params=query,
                )
                response.raise_for_status()
                body = response.json()
            except (httpx.HTTPError, ValueError):
                raise WeatherError("Ecowitt is temporarily unavailable.") from None
        if (
            not isinstance(body, dict)
            or body.get("code") != 0
            or not isinstance(body.get("data"), dict)
        ):
            raise WeatherError("Ecowitt returned an unsuccessful response.")
        return body["data"]

    async def current(self) -> Current:
        return current_reading(await self.fetch("real_time", call_back="all"))

    async def history(self, period: Period) -> History:
        days, minutes, cycle = RANGES[period]
        end = int(time.time()) // (minutes * 60) * minutes * 60

        def utc(at: int) -> str:
            return datetime.fromtimestamp(at, UTC).strftime("%Y-%m-%d %H:%M:%S")

        groups = ",".join(dict.fromkeys(group for group, _ in CHANNELS.values()))
        data = await self.fetch(
            "history",
            call_back=groups,
            cycle_type=cycle,
            start_date=utc(end - days * 86400 + 1),
            end_date=utc(end),
        )
        return historical_rows(data, period, minutes)
