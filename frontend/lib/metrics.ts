import { locales, translator } from "./i18n";
import type { Language, Metric, Units, Zone } from "./models";

type Quantity =
  | "temperature"
  | "humidity"
  | "speed"
  | "direction"
  | "rain"
  | "rate"
  | "pressure"
  | "solar"
  | "uv";
const quantities = {
  temperature: ["°C", "°F", 1, 1.8, 32],
  humidity: ["%", "%", 0, 1, 0],
  speed: ["km/h", "mph", 1, 0.621371, 0],
  direction: ["°", "°", 0, 1, 0],
  rain: ["mm", "in", 1, 1 / 25.4, 0],
  rate: ["mm/h", "in/h", 1, 1 / 25.4, 0],
  pressure: ["hPa", "inHg", 1, 0.029529983, 0],
  solar: ["W/m²", "W/m²", 0, 1, 0],
  uv: ["", "", 0, 1, 0],
} as const;

interface Definition {
  quantity: Quantity;
  colorToken: string;
}
export const metrics = {
  temperature: { quantity: "temperature", colorToken: "--chart-outdoor" },
  humidity: { quantity: "humidity", colorToken: "--chart-outdoor" },
  wind: { quantity: "speed", colorToken: "--chart-wind" },
  gust: { quantity: "speed", colorToken: "--chart-wind" },
  direction: { quantity: "direction", colorToken: "--chart-wind" },
  rain: { quantity: "rain", colorToken: "--chart-rain" },
  rate: { quantity: "rate", colorToken: "--chart-rain" },
  indoor: { quantity: "temperature", colorToken: "--chart-indoor" },
  indoorHumidity: { quantity: "humidity", colorToken: "--chart-indoor" },
  pressure: { quantity: "pressure", colorToken: "--chart-pressure" },
  absolute: { quantity: "pressure", colorToken: "--chart-pressure" },
  solar: { quantity: "solar", colorToken: "--chart-solar" },
  uv: { quantity: "uv", colorToken: "--chart-solar" },
  dew: { quantity: "temperature", colorToken: "--chart-outdoor" },
} satisfies Record<Metric, Definition>;

export function display(metric: Metric, units: Units, language: Language = "en") {
  const quantity = metrics[metric].quantity;
  const [metricUnit, imperialUnit, precision, factor, offset] = quantities[quantity];
  const imperial = units === "imperial";
  const digits =
    imperial && ["rain", "rate", "pressure"].includes(quantity) ? 2 : Number(precision);
  const formatter = new Intl.NumberFormat(locales[language], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  });
  function convert(value: number | null | undefined) {
    return value == null ? null : imperial ? value * factor + offset : value;
  }
  function formatNumber(value: number | null) {
    return value == null ? "—" : formatter.format(value);
  }
  return {
    unit: imperial ? imperialUnit : metricUnit,
    digits,
    convert,
    format: (value: number | null | undefined) => formatNumber(convert(value)),
    formatNumber,
  };
}
export const zoneLabels: Record<Zone, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Tokyo": "JST",
  UTC: "UTC",
};
export function stationDayStart(seconds: number) {
  const wibOffset = 7 * 3600;
  return Math.floor((seconds + wibOffset) / 86400) * 86400 - wibOffset;
}

export function observationAge(elapsedSeconds: number, language: Language) {
  const minutes = Math.floor(elapsedSeconds / 60);
  const t = translator(language);
  if (elapsedSeconds < -60) return t("clockAhead");
  if (minutes < 1) return t("justNow");
  const relative = new Intl.RelativeTimeFormat(locales[language], { style: "short" });
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) {
    return t("hoursAgo", { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
  }
  return relative.format(-Math.floor(minutes / 1440), "day");
}
export function clock(at: number, zone: Zone, seconds = false, language: Language = "en") {
  return new Intl.DateTimeFormat(locales[language], {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(seconds ? { second: "2-digit" } : {}),
  }).format(at * 1000);
}
export function date(at: number, zone: Zone, year = true, language: Language = "en") {
  return new Intl.DateTimeFormat(locales[language], {
    timeZone: zone,
    day: "2-digit",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  }).format(at * 1000);
}
export function compassPoint(degrees: number) {
  return [
    "N",
    "NNE",
    "NE",
    "ENE",
    "E",
    "ESE",
    "SE",
    "SSE",
    "S",
    "SSW",
    "SW",
    "WSW",
    "W",
    "WNW",
    "NW",
    "NNW",
  ][Math.round(degrees / 22.5) % 16];
}
export function numeric(values: (number | null | undefined)[]) {
  return values.filter((value): value is number => value != null && Number.isFinite(value));
}
export function average(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
