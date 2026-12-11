export type Period = "24h" | "7d" | "30d";
export type Zone = "Asia/Jakarta" | "Asia/Tokyo" | "UTC";
export type Units = "metric" | "imperial";
export type Role = "admin" | "viewer";
export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  timezone: Zone;
  units: Units;
}
export type Metric =
  | "temperature"
  | "humidity"
  | "dew"
  | "indoor"
  | "indoorHumidity"
  | "wind"
  | "gust"
  | "direction"
  | "rain"
  | "rate"
  | "pressure"
  | "absolute"
  | "solar"
  | "uv";
export interface Observation {
  at: number;
  values: Partial<Record<Metric, number | null>>;
}
export interface Current extends Observation {
  measured_at: Partial<Record<Metric, number>>;
}
export interface History {
  source: StationStatus["source"];
  period: Period;
  interval_minutes: number;
  rows: Observation[];
}
export interface StationStatus {
  source: "mock" | "ecowitt";
  state: "fresh" | "stale" | "empty" | "error";
  observed_at: number | null;
  last_attempt: number | null;
  poll_seconds: number;
  message: string | null;
}
export interface Snapshot {
  reading: Current | null;
  status: StationStatus;
}
