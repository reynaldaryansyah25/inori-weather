import math
import time

from .ecowitt import CHANNELS, RANGES, current_reading, historical_rows
from .models import Current, History, Period


def noise(k: int) -> float:
    value = math.sin(k * 12.9898 + 78.233) * 43758.5453
    return value - math.floor(value)


def measurements(at: int) -> dict[str, float]:
    local = at + 7 * 3600
    day, second = divmod(local, 86400)
    hour = second / 3600
    warmth = math.cos((hour - 14) * math.pi / 12)
    daylight = max(0.0, math.sin((hour - 6) * math.pi / 12))
    jitter = noise(at // 300)
    variation = noise(day) - 0.5
    temp = 28.4 + 3.7 * warmth + variation + (jitter - 0.5) * 0.45
    humidity = round(77 - 10 * warmth + jitter * 2)
    gamma = math.log(humidity / 100) + 17.62 * temp / (243.12 + temp)
    speed = 8.4 + 3.1 * warmth + jitter * 4
    storm = max(0, noise(day + 13) - 0.25) * 15
    rain = storm * min(1.0, max(0.0, (hour - 13) / 3))
    pressure = (
        1012 + 1.4 * math.sin((hour - 8) * math.pi / 6) + variation + jitter * 0.15
    )
    return {
        "temperature": temp,
        "humidity": humidity,
        "dew": 243.12 * gamma / (17.62 - gamma),
        "indoor": 26.5
        + 1.4 * math.cos((hour - 16) * math.pi / 12)
        + variation / 2
        + jitter / 6,
        "indoorHumidity": round(67 - warmth * 4 + jitter),
        "wind": speed,
        "gust": speed + 3 + jitter * 3,
        "direction": round(151 + 28 * warmth + jitter * 14),
        "rain": rain,
        "rate": storm / 3 if 13 <= hour < 16 else 0,
        "pressure": pressure,
        "absolute": pressure - 4.2,
        "solar": round(890 * daylight * (0.85 + jitter * 0.15)),
        "uv": round(9 * daylight),
    }


UNITS = {
    "temperature": "°C",
    "indoor": "°C",
    "dew": "°C",
    "humidity": "%",
    "indoorHumidity": "%",
    "wind": "km/h",
    "gust": "km/h",
    "direction": "°",
    "rain": "mm",
    "rate": "mm/h",
    "pressure": "hPa",
    "absolute": "hPa",
    "solar": "W/m²",
    "uv": "",
}


class MockWeather:
    def __init__(self):
        self.observed_at = int(time.time()) // 300 * 300

    async def current(self) -> Current:
        self.observed_at = int(time.time()) // 300 * 300
        at = self.observed_at
        data: dict = {}
        for key, value in measurements(at).items():
            group, field = CHANNELS[key]
            data.setdefault(group, {})[field] = {
                "time": str(at),
                "unit": UNITS[key],
                "value": f"{value:.2f}",
            }
        return current_reading(data)

    async def history(self, period: Period) -> History:
        days, minutes, _ = RANGES[period]
        step = minutes * 60
        end = self.observed_at // step * step
        data: dict = {}
        for at in range(end - days * 86400 + step, end + 1, step):
            for key, value in measurements(at).items():
                group, field = CHANNELS[key]
                item = data.setdefault(group, {}).setdefault(
                    field, {"unit": UNITS[key], "list": {}}
                )
                item["list"][str(at)] = f"{value:.2f}"
        return historical_rows(data, period, minutes, "mock")
