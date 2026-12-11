import type { Metric, Units, Zone } from "./models";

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
  label: string;
  quantity: Quantity;
  colorToken: string;
}
export const metrics = {
  temperature: { label: "Outdoor temperature", quantity: "temperature", colorToken: "--amber" },
  humidity: { label: "Outdoor humidity", quantity: "humidity", colorToken: "--blue" },
  wind: { label: "Wind speed", quantity: "speed", colorToken: "--cyan" },
  gust: { label: "Wind gust", quantity: "speed", colorToken: "--cyan" },
  direction: { label: "Wind direction", quantity: "direction", colorToken: "--cyan" },
  rain: { label: "Rainfall since midnight", quantity: "rain", colorToken: "--blue" },
  rate: { label: "Rain rate", quantity: "rate", colorToken: "--blue" },
  indoor: { label: "Indoor temperature", quantity: "temperature", colorToken: "--purple" },
  indoorHumidity: { label: "Indoor humidity", quantity: "humidity", colorToken: "--purple" },
  pressure: { label: "Relative pressure", quantity: "pressure", colorToken: "--green" },
  absolute: { label: "Absolute pressure", quantity: "pressure", colorToken: "--green" },
  solar: { label: "Solar irradiance", quantity: "solar", colorToken: "--amber" },
  uv: { label: "UV index", quantity: "uv", colorToken: "--amber" },
  dew: { label: "Dew point", quantity: "temperature", colorToken: "--amber" },
} satisfies Record<Metric, Definition>;

export function display(metric: Metric, units: Units) {
  const quantity = metrics[metric].quantity;
  const [metricUnit, imperialUnit, precision, factor, offset] = quantities[quantity];
  const imperial = units === "imperial";
  const digits =
    imperial && ["rain", "rate", "pressure"].includes(quantity) ? 2 : Number(precision);
  function convert(value: number | null | undefined) {
    return value == null ? null : imperial ? value * factor + offset : value;
  }
  return {
    unit: imperial ? imperialUnit : metricUnit,
    digits,
    convert,
    format: (value: number | null | undefined) => convert(value)?.toFixed(digits) ?? "—",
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

export function observationAge(elapsedSeconds: number) {
  const minutes = Math.floor(elapsedSeconds / 60);
  if (elapsedSeconds < -60) return "Station clock ahead";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`;
  const days = Math.floor(minutes / 1440);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}
export function clock(at: number, zone: Zone, seconds = false) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  }).format(at * 1000);
}
export function date(at: number, zone: Zone, year = true) {
  return new Intl.DateTimeFormat("en-GB", {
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
