"use client";
import { useState } from "react";
import {
  ChartNoAxesCombined,
  CloudRain,
  Gauge,
  House,
  Sun,
  Thermometer,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { Current, History, Metric } from "@/lib/models";
import { translateError } from "@/lib/i18n";
import {
  average,
  clock,
  date,
  display,
  metrics,
  numeric,
  observationAge,
  stationDayStart,
  zoneLabels,
} from "@/lib/metrics";
import { useWeatherHistory } from "@/lib/use-resource";
import { useWallClock } from "@/lib/use-wall-clock";
import { useWorkspace } from "./session";
import { PageHeading } from "./brand";
import { Compass, RainChart, Spark } from "./instruments";
import { HistoryPanel } from "./history";

function Sensor({
  title,
  icon: Icon,
  channel,
  metric,
  onSelect,
  selected,
  children,
}: {
  title: string;
  icon: LucideIcon;
  channel: string;
  metric: Metric;
  onSelect: (m: Metric) => void;
  selected: Metric;
  children: React.ReactNode;
}) {
  const { t } = useWorkspace();
  return (
    <article className={"sensor" + (metric === selected ? " selected" : "")}>
      <header className="sensor-head">
        <Icon size={18} color={`var(${metrics[metric].colorToken})`} />
        <h2>{title}</h2>
        <span className="channel">{channel}</span>
        <button
          className="chart-link"
          aria-label={t("showHistory", { label: title })}
          onClick={() => onSelect(metric)}
        >
          <ChartNoAxesCombined size={15} />
        </button>
      </header>
      {children}
    </article>
  );
}
function Foot({ label, value }: { label: string; value: string }) {
  return (
    <div className="sensor-foot">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
function dailyRain(today: number, week?: History, current?: Current | null) {
  const rows = week?.rows ?? [];
  const result = new Map<number, number>();
  function record(at: number | undefined, rain: number | null | undefined) {
    if (at == null || rain == null) return;
    const key = stationDayStart(at);
    result.set(key, Math.max(rain, result.get(key) ?? rain));
  }
  for (const row of rows) record(row.at, row.values.rain);
  record(current?.measured_at.rain, current?.values.rain);
  return Array.from({ length: 7 }, (_, i) => {
    const at = today - (6 - i) * 86400;
    return { at, value: result.get(at) ?? null, isToday: at === today };
  });
}
function Measure({
  metric: key,
  label,
  dayStart,
}: {
  metric: Metric;
  label: string;
  dayStart?: number;
}) {
  const { snapshot, profile, t } = useWorkspace();
  const observation = snapshot?.reading;
  const format = display(key, profile.units, profile.language);
  const time = observation?.measured_at[key];
  const value =
    dayStart == null || (time != null && stationDayStart(time) === dayStart)
      ? observation?.values[key]
      : null;
  const delayed =
    time &&
    snapshot?.status.last_attempt &&
    snapshot.status.last_attempt - time > Math.max(600, snapshot.status.poll_seconds * 3);
  return (
    <div
      title={
        time
          ? date(time, profile.timezone, true, profile.language) +
            " " +
            clock(time, profile.timezone, false, profile.language) +
            " " +
            zoneLabels[profile.timezone]
          : undefined
      }
    >
      <div className="metric-label">
        {label}
        {delayed ? <span className="stale"> · {t("stale")}</span> : null}
      </div>
      <div className="measure">
        <span className="value">{format.format(value)}</span>
        <span className="unit">{format.unit}</span>
      </div>
    </div>
  );
}
function ObservationHeading() {
  const { profile, snapshot, weatherError, t } = useWorkspace();
  const observation = snapshot?.reading;
  const status = snapshot?.status;
  const now = useWallClock();
  const age = observation && now != null ? now - observation.at : null;
  const stale =
    observation &&
    (weatherError ||
      status?.state === "stale" ||
      (age != null && status && age > Math.max(600, status.poll_seconds * 3)));
  return (
    <PageHeading
      eyebrow={t("observationsHeading")}
      title={t("weatherOverview")}
      subtitle={t("weatherSubtitle")}
    >
      <div className="observation">
        <div className={"freshness" + (stale ? " stale" : "")}>
          <span className="dot" />
          {t(stale
            ? "staleObservation"
            : status?.state === "fresh"
              ? "currentObservation"
              : status || weatherError
                ? "noObservation"
                : "connecting")}
        </div>
        {observation && (
          <>
            <div>
              {t(stale ? "lastObserved" : "observed")}{" "}
              <time dateTime={new Date(observation.at * 1000).toISOString()}>
                {clock(observation.at, profile.timezone, true, profile.language)} {zoneLabels[profile.timezone]}
              </time>
              {age != null && (
                <span className={stale ? "observation-age stale" : "observation-age"}>
                  {" "}
                  · {observationAge(age, profile.language)}
                </span>
              )}
            </div>
            <div>{date(observation.at, profile.timezone, true, profile.language)}</div>
          </>
        )}
      </div>
    </PageHeading>
  );
}
function RainfallReadings({ week }: { week?: History }) {
  const { snapshot, profile, t } = useWorkspace();
  const today = useWallClock(stationDayStart);
  const days = today == null ? [] : dailyRain(today, week, snapshot?.reading);
  const recorded = numeric(days.map((day) => day.value));
  const format = display("rain", profile.units, profile.language);
  const total = recorded.length === 7 ? recorded.reduce((sum, v) => sum + v, 0) : null;
  return (
    <>
      <div className="rain-mid">
        <Measure metric="rain" label={t("today") + " · WIB"} dayStart={today ?? undefined} />
        <Measure metric="rate" label={t("rate")} />
      </div>
      <RainChart days={days} units={profile.units} />
      <Foot
        label={t("rainTotal")}
        value={total == null ? "—" : format.format(total) + " " + format.unit}
      />
    </>
  );
}
const uvColors = [
  "var(--success)",
  "var(--success)",
  "var(--chart-solar)",
  "var(--chart-solar)",
  "var(--chart-solar)",
  "var(--uv-high)",
  "var(--uv-high)",
  "var(--danger)",
  "var(--danger)",
  "var(--danger)",
  "var(--uv-extreme)",
];
function SolarReadings({ uv }: { uv?: number | null }) {
  const { t } = useWorkspace();
  return (
    <>
      <div className="solar-main">
        <Measure metric="solar" label={t("solar")} />
        <div>
          <Measure metric="uv" label={t("uv")} />
          <span className="uv-label">
            {uv == null
              ? "—"
              : t(uv < 3
                ? "low"
                : uv < 6
                  ? "moderate"
                  : uv < 8
                    ? "high"
                    : uv < 11
                      ? "veryHigh"
                      : "extreme")}
          </span>
        </div>
      </div>
      <div className="uv-scale">
        {uvColors.map((color, i) => (
          <i
            key={i}
            style={{
              backgroundColor: color,
              opacity: uv != null && i < uv ? 1 : 0.28,
            }}
          />
        ))}
      </div>
      <div className="spark-caption">
        <span>{t("low")}</span>
        <span>{t("extreme")}</span>
      </div>
    </>
  );
}
export function Dashboard() {
  const { snapshot, weatherError, profile, t } = useWorkspace();
  const day = useWeatherHistory("24h", snapshot?.history_revision);
  const week = useWeatherHistory("7d");
  const [metric, setMetric] = useState<Metric>("temperature");
  const observation = snapshot?.reading;
  const values = observation?.values ?? {};
  const rows = day?.value?.rows ?? [];
  const series = (key: Metric) => numeric(rows.map((row) => row.values[key]));
  function unit(key: Metric, value: number | null | undefined) {
    if (value == null) return "—";
    const format = display(key, profile.units, profile.language);
    return format.format(value) + " " + format.unit;
  }
  function trend(key: Metric, label: string) {
    const points = series(key);
    const format = display(key, profile.units, profile.language);
    const range = points.length
      ? format.format(Math.min(...points)) + "–" + format.format(Math.max(...points)) + " " + format.unit
      : "—";
    return (
      <>
        <Spark rows={rows} metric={key} label={label} />
        <div className="spark-caption">
          <span>{label}</span>
          <span>{range}</span>
        </div>
      </>
    );
  }
  const peaks = (key: Metric) => {
    const points = series(key);
    return points.length ? Math.max(...points) : null;
  };
  const common = {
    selected: metric,
    onSelect: (m: Metric) => {
      setMetric(m);
      document.getElementById("analysis")?.scrollIntoView({ block: "nearest" });
    },
  };
  const pressureAt = observation?.measured_at.pressure;
  const before = pressureAt
    ? day?.value?.rows.findLast(
        (row) =>
          row.values.pressure != null &&
          row.at <= pressureAt - 10800 &&
          row.at > pressureAt - 10800 - 600,
      )?.values.pressure
    : null;
  const change = values.pressure != null && before != null ? values.pressure - before : null;
  const direction = values.direction;
  const status = snapshot?.status;

  return (
    <>
      <ObservationHeading />
      {(weatherError || status?.message || week?.error) && (
        <p className="inline-error" role="alert">
          {[weatherError, status?.message, week?.error]
            .flatMap((message) => message ? [translateError(message, t)] : [])
            .join(" · ")}
        </p>
      )}
      {status?.state === "empty" && (
        <p className="notice" role="status">
          {t("firstObservation")}
        </p>
      )}
      <div className="primary-readings">
        <Sensor
          {...common}
          title={t("outdoor")}
          icon={Thermometer}
          channel="WS69"
          metric="temperature"
        >
          <div className="split-measures">
            <Measure metric="temperature" label={t("airTemperature")} />
            <Measure metric="humidity" label={t("airHumidity")} />
          </div>
          {trend("temperature", t("temperatureTrend"))}
          <Foot label={t("dew")} value={unit("dew", values.dew)} />
        </Sensor>
        <Sensor {...common} title={t("windPanel")} icon={Wind} channel="WS69" metric="wind">
          <div className="wind-main">
            <div>
              <Measure metric="wind" label={t("wind")} />
              <div className="wind-gust">
                <Measure metric="gust" label={t("gust")} />
              </div>
            </div>
            <Compass degrees={direction} />
          </div>
          <Foot label={t("peakGust")} value={unit("gust", peaks("gust"))} />
        </Sensor>
      </div>
      <div className="secondary-readings">
        <Sensor {...common} title={t("rainfallPanel")} icon={CloudRain} channel="WS69" metric="rain">
          <RainfallReadings week={week?.value} />
        </Sensor>
        <Sensor {...common} title={t("indoorConditions")} icon={House} channel="GW1100" metric="indoor">
          <div className="split-measures">
            <Measure metric="indoor" label={t("airTemperature")} />
            <Measure metric="indoorHumidity" label={t("airHumidity")} />
          </div>
          {trend("indoor", t("temperatureTrend"))}
          <Foot label={t("indoorAverage")} value={unit("indoor", average(series("indoor")))} />
        </Sensor>
        <Sensor
          {...common}
          title={t("pressurePanel")}
          icon={Gauge}
          channel="GW1100"
          metric="pressure"
        >
          <Measure metric="pressure" label={t("pressure")} />
          <div className="pressure-secondary">
            {t("absoluteShort")} <strong>{unit("absolute", values.absolute)}</strong>
          </div>
          {trend("pressure", t("relativeTrend"))}
          <Foot
            label={t("pressureChange")}
            value={(change != null && change > 0 ? "+" : "") + unit("pressure", change)}
          />
        </Sensor>
        <Sensor {...common} title={t("solarPanel")} icon={Sun} channel="WS69" metric="solar">
          <SolarReadings uv={values.uv} />
          <Spark
            rows={rows}
            metric="solar"
            label={t("solarTrend")}
          />
          <Foot label={t("peakSolar")} value={unit("solar", peaks("solar"))} />
        </Sensor>
      </div>
      <HistoryPanel
        metric={metric}
        selectMetric={setMetric}
        day={day?.value}
        dayError={day?.error}
      />
    </>
  );
}
