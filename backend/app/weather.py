import asyncio
import logging
import time

from .config import Config
from .ecowitt import RANGES, EcowittClient, WeatherError
from .models import (
    Current,
    History,
    Metric,
    Observation,
    Period,
    Snapshot,
    StationStatus,
)

logger = logging.getLogger(__name__)
LIVE_WAIT_SECONDS = 20
HISTORY_CACHE_SECONDS = 60
DAY_SECONDS = 24 * 60 * 60


class WeatherService:
    def __init__(self, config: Config, client: EcowittClient):
        self.config = config
        self.client = client
        self.reading: Current | None = None
        self.error: str | None = None
        self.attempt: int | None = None
        self.poll_finished = asyncio.Event()
        self.histories: dict[Period, tuple[float, History]] = {}
        self.history_lock = asyncio.Lock()
        self.live_history: dict[int, dict[Metric, float]] = {}
        self.history_revision = 0

    async def refresh(self):
        attempted_at = int(time.time())
        try:
            reading = await self.client.current()
            if self.reading is None or reading.at >= self.reading.at:
                self.reading = reading
                self.record_live(reading, attempted_at)
            self.error = None
        except WeatherError as exc:
            message = str(exc)
            if message != self.error:
                logger.warning("Weather polling failed: %s", message)
            self.error = message
        self.attempt = attempted_at
        completed = self.poll_finished
        self.poll_finished = asyncio.Event()
        completed.set()

    def record_live(self, reading: Current, now: int) -> None:
        cutoff = now - DAY_SECONDS
        self.live_history = {
            at: values for at, values in self.live_history.items() if at >= cutoff
        }
        changed = False
        for metric, value in reading.values.items():
            at = reading.measured_at.get(metric)
            if value is None or at is None or not cutoff <= at <= now + 60:
                continue
            row = self.live_history.setdefault(at, {})
            if row.get(metric) != value:
                row[metric] = value
                changed = True
        if changed:
            self.history_revision += 1

    async def poll(self):
        failures = 0
        while True:
            await self.refresh()
            failures = min(3, failures + 1) if self.error else 0
            await asyncio.sleep(self.config.ecowitt_poll_interval * 2**failures)

    async def wait_for_snapshot(self, after_attempt: int) -> Snapshot:
        if (self.attempt or 0) == after_attempt:
            try:
                await asyncio.wait_for(self.poll_finished.wait(), LIVE_WAIT_SECONDS)
            except TimeoutError:
                pass
        return self.snapshot()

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
            source="ecowitt",
            state=state,
            observed_at=at,
            last_attempt=self.attempt,
            poll_seconds=self.config.ecowitt_poll_interval,
            message=self.error,
        )
        return Snapshot(
            reading=self.reading, status=status, history_revision=self.history_revision
        )

    async def history(self, period: Period) -> History:
        async with self.history_lock:
            cached = self.histories.get(period)
            if cached and cached[0] > time.monotonic():
                archive = cached[1]
            else:
                try:
                    archive = await self.client.history(period)
                except WeatherError as exc:
                    if period != "24h" or not self.live_history:
                        raise
                    archive = History(
                        source="ecowitt",
                        period=period,
                        interval_minutes=RANGES[period][1],
                        rows=cached[1].rows if cached else [],
                        archive_error=str(exc),
                    )
                self.histories[period] = (
                    time.monotonic() + HISTORY_CACHE_SECONDS,
                    archive,
                )
        return self.merge_live(archive) if period == "24h" else archive

    def merge_live(self, archive: History) -> History:
        cutoff = int(time.time()) - DAY_SECONDS
        live = {at: values for at, values in self.live_history.items() if at >= cutoff}
        if not live:
            return archive

        # Keep the archive for a sensor in buckets without a real-time reading.
        bucket_seconds = archive.interval_minutes * 60
        live_metrics: dict[int, set[Metric]] = {}
        for at, values in live.items():
            live_metrics.setdefault(at // bucket_seconds, set()).update(values)
        rows: dict[int, dict[Metric, float | None]] = {}
        for row in archive.rows:
            if row.at < cutoff:
                continue
            covered = live_metrics.get(row.at // bucket_seconds, set())
            values = {
                metric: value
                for metric, value in row.values.items()
                if metric not in covered
            }
            if values:
                rows[row.at] = values
        for at, values in live.items():
            rows.setdefault(at, {}).update(values)
        return archive.model_copy(
            update={
                "rows": [Observation(at=at, values=rows[at]) for at in sorted(rows)],
                "live_from": min(live),
            }
        )
