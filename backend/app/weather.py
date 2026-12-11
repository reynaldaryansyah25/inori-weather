import asyncio
import time
from typing import Protocol

from .config import Config
from .ecowitt import WeatherError
from .models import Current, History, Period, Snapshot, StationStatus


class WeatherProvider(Protocol):
    async def current(self) -> Current: ...
    async def history(self, period: Period) -> History: ...


class WeatherService:
    def __init__(self, config: Config, provider: WeatherProvider):
        self.config = config
        self.provider = provider
        self.reading: Current | None = None
        self.error: str | None = None
        self.attempt: int | None = None
        self.histories: dict[Period, tuple[float, History]] = {}
        self.history_lock = asyncio.Lock()

    async def refresh(self):
        self.attempt = int(time.time())
        try:
            reading = await self.provider.current()
            if self.reading and reading.at > self.reading.at:
                self.histories.clear()
            if self.reading is None or reading.at >= self.reading.at:
                self.reading = reading
            self.error = None
        except WeatherError as exc:
            self.error = str(exc)

    async def poll(self):
        failures = 0
        while True:
            await self.refresh()
            failures = min(3, failures + 1) if self.error else 0
            await asyncio.sleep(self.config.ecowitt_poll_interval * 2**failures)

    def snapshot(self) -> Snapshot:
        at = self.reading.at if self.reading else None
        state = "empty"
        if at:
            stale = self.error or time.time() - at > max(
                600, self.config.ecowitt_poll_interval * 3
            )
            state = "stale" if stale else "fresh"
        elif self.error:
            state = "error"
        status = StationStatus(
            source=self.config.weather_provider,
            state=state,
            observed_at=at,
            last_attempt=self.attempt,
            poll_seconds=self.config.ecowitt_poll_interval,
            message=self.error,
        )
        return Snapshot(reading=self.reading, status=status)

    async def history(self, period: Period) -> History:
        async with self.history_lock:
            cached = self.histories.get(period)
            if cached and cached[0] > time.monotonic():
                return cached[1]
            result = await self.provider.history(period)
            self.histories[period] = (
                time.monotonic() + self.config.ecowitt_poll_interval,
                result,
            )
            return result
