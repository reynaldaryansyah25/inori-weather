import asyncio
import math
import time
from collections.abc import Iterator
from datetime import UTC, datetime

import httpx

from .config import Config
from .models import Current, History, Observation, Period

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
SENSOR_GROUPS = ",".join(dict.fromkeys(group for group, _ in CHANNELS.values()))
RANGES = {"24h": (1, 5, "5min"), "7d": (7, 30, "30min"), "30d": (30, 240, "4hour")}
RESULT_ERRORS = {
    -1: "Ecowitt is busy. Try again shortly.",
    40010: "Ecowitt rejected the application key.",
    40011: "Ecowitt rejected the API key.",
    40012: "Ecowitt rejected the station MAC address.",
    44001: "Ecowitt has no data for this request.",
    48001: "The Ecowitt API key cannot access this station.",
}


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


def fields(data: dict[str, object]) -> Iterator[tuple[str, dict[str, object]]]:
    for key, (group, field) in CHANNELS.items():
        section = data.get(group)
        item = section.get(field) if isinstance(section, dict) else None
        if isinstance(item, dict):
            yield key, item


def current_reading(data: dict[str, object]) -> Current:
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


def historical_rows(data: dict[str, object], period: Period, minutes: int) -> History:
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
    return History(source="ecowitt", period=period, interval_minutes=minutes, rows=rows)


class EcowittClient:
    def __init__(self, config: Config, http: httpx.AsyncClient):
        self.config = config
        self.http = http
        self.lock = asyncio.Lock()
        self.next_request = 0.0

    async def _fetch(self, endpoint: str, **params: str) -> dict[str, object]:
        cfg = self.config
        keys = {
            "application_key": cfg.ecowitt_application_key.get_secret_value().strip(),
            "api_key": cfg.ecowitt_api_key.get_secret_value().strip(),
            "mac": cfg.ecowitt_mac.get_secret_value().strip(),
        }
        if not all(keys.values()):
            raise WeatherError("Ecowitt credentials are incomplete.")
        try:
            base_url = httpx.URL(cfg.ecowitt_base_url)
        except httpx.InvalidURL:
            raise WeatherError("The Ecowitt base URL is invalid.") from None
        if (
            base_url.scheme != "https"
            or not base_url.host
            or base_url.userinfo
            or base_url.query
            or base_url.fragment
        ):
            raise WeatherError(
                "The Ecowitt base URL must use HTTPS and omit credentials, queries, and fragments."
            )
        url = base_url.copy_with(path=f"{base_url.path.rstrip('/')}/device/{endpoint}")
        query = {
            **keys,
            "call_back": SENSOR_GROUPS,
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
                    url, params=query, follow_redirects=False
                )
            except httpx.TimeoutException:
                raise WeatherError("The Ecowitt request timed out.") from None
            except httpx.RequestError:
                raise WeatherError("Could not connect to Ecowitt.") from None
        if response.status_code == 429:
            raise WeatherError("Ecowitt rate limit reached. Try again shortly.")
        if not response.is_success:
            raise WeatherError(f"Ecowitt returned HTTP {response.status_code}.")
        try:
            body = response.json()
        except ValueError:
            raise WeatherError("Ecowitt returned invalid JSON.") from None
        code = body.get("code") if isinstance(body, dict) else None
        if type(code) is not int:
            raise WeatherError("Ecowitt returned an invalid response.")
        if code:
            raise WeatherError(
                RESULT_ERRORS.get(code, f"Ecowitt rejected the request (code {code}).")
            )
        data = body.get("data")
        if data == []:
            return {}
        if not isinstance(data, dict):
            raise WeatherError("Ecowitt returned invalid sensor data.")
        return data

    async def current(self) -> Current:
        return current_reading(await self._fetch("real_time"))

    async def history(self, period: Period) -> History:
        days, minutes, cycle = RANGES[period]
        end = int(time.time()) // (minutes * 60) * minutes * 60

        def utc(at: int) -> str:
            return datetime.fromtimestamp(at, UTC).strftime("%Y-%m-%d %H:%M:%S")

        data = await self._fetch(
            "history",
            cycle_type=cycle,
            start_date=utc(end - days * 86400 + 1),
            end_date=utc(end),
        )
        return historical_rows(data, period, minutes)
