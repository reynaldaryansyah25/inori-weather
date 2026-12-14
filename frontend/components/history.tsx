"use client";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Download } from "lucide-react";
import {
  average,
  clock,
  compassPoint,
  date,
  display,
  metrics,
  numeric,
  zoneLabels,
} from "@/lib/metrics";
import type { History, Metric, Observation, Period } from "@/lib/models";
import { translateError, type Translate } from "@/lib/i18n";
import { useWeatherHistory } from "@/lib/use-resource";
import { PageHeading } from "./brand";
import { useWorkspace } from "./session";

function LoadingChart() {
  const { t } = useWorkspace();
  return <div className="chart-state">{t("loadingChart")}</div>;
}

const Chart = dynamic(() => import("./history-chart").then((m) => m.HistoryChart), {
  ssr: false,
  loading: LoadingChart,
});
const periods: Period[] = ["24h", "7d", "30d"];
const periodLabels = { "24h": "periodHours", "7d": "periodWeek", "30d": "periodMonth" } as const;
const timeLabels = { "24h": "lastHours", "7d": "lastWeek", "30d": "lastMonth" } as const;
function statistics(metric: Metric, values: number[], t: Translate) {
  if (metric === "direction") {
    const sin = average(values.map((v) => Math.sin((v * Math.PI) / 180))) ?? 0;
    const cos = average(values.map((v) => Math.cos((v * Math.PI) / 180))) ?? 0;
    const angle =
      Math.hypot(sin, cos) < 0.0001 ? null : ((Math.atan2(sin, cos) * 180) / Math.PI + 360) % 360;
    return [
      [t("meanBearing"), angle],
      [t("latestBearing"), values.at(-1)],
      [t("bearing"), angle == null ? "—" : compassPoint(angle)],
    ] as const;
  }
  const minimum = values.length ? Math.min(...values) : null;
  const maximum = values.length ? Math.max(...values) : null;
  return metric === "rain"
    ? ([
        [t("lowestObserved"), minimum],
        [t("latestObserved"), values.at(-1)],
        [t("peakAccumulation"), maximum],
      ] as const)
    : ([
        [t("minimum"), minimum],
        [t("average"), average(values)],
        [t("maximum"), maximum],
      ] as const);
}

function samplingLabel(t: Translate, data?: History) {
  if (!data) return "—";
  return data.live_from != null ? t("liveUpdates") : t("archiveMinutes", { n: data.interval_minutes });
}

function RecordTable({
  data,
  records,
  metric,
  error,
}: {
  data?: History;
  records: Observation[];
  metric: Metric;
  error?: string;
}) {
  const { profile, t } = useWorkspace();
  const zone = profile.timezone;
  const format = display(metric, profile.units, profile.language);
  const zoneLabel = zoneLabels[zone];
  return (
    <section className="panel table-panel">
      <div className="table-header">
        <h2>{t("observationRecords")}</h2>
        <span>{samplingLabel(t, data)}</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t("timeColumn", { zone: zoneLabel })}</th>
              <th>{t(metric)}</th>
              <th>{t("unit")}</th>
            </tr>
          </thead>
          <tbody>
            {records
              .slice(-12)
              .reverse()
              .map((row) => (
                <tr key={row.at}>
                  <td>
                    <time dateTime={new Date(row.at * 1000).toISOString()}>
                      {date(row.at, zone, true, profile.language)} ·{" "}
                      {clock(row.at, zone, data?.period === "24h", profile.language)}
                    </time>
                  </td>
                  <td className="num">{format.format(row.values[metric])}</td>
                  <td>{format.unit || t("unitIndex")}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <footer className="table-meta">
        {data
          ? t("sampleCount", { shown: Math.min(records.length, 12), total: records.length })
          : error ? translateError(error, t) : t("loadingRecords")}
      </footer>
    </section>
  );
}
interface Props {
  metric: Metric;
  selectMetric: (m: Metric) => void;
  large?: boolean;
  day?: History;
  dayError?: string;
}
export function HistoryPanel({ metric, selectMetric, large = false, day, dayError }: Props) {
  const { profile, snapshot, t } = useWorkspace();
  const [period, setPeriod] = useState<Period>("24h");
  const useDay = !large && period === "24h";
  const response = useWeatherHistory(useDay ? null : period, snapshot?.history_revision);
  const data = useDay ? day : response?.value;
  const error = useDay ? dayError : response?.error;
  const format = display(metric, profile.units, profile.language);
  const zone = profile.timezone;
  const zoneLabel = zoneLabels[zone];
  const records = useMemo(
    () => data?.rows.filter((row) => Object.hasOwn(row.values, metric)) ?? [],
    [data, metric],
  );
  const values = numeric(records.map((row) => row.values[metric]));
  const stats = statistics(metric, values, t);
  function exportCsv() {
    if (!data) return;
    const lines = [
      ["timestamp_utc", "local_time_" + zoneLabel, "parameter", "value", "unit", "source"].join(
        ",",
      ),
      ...records.map((row) =>
        [
          new Date(row.at * 1000).toISOString(),
          date(row.at, zone) + " " + clock(row.at, zone, period === "24h"),
          metric,
          format.convert(row.values[metric])?.toFixed(format.digits) ?? "",
          format.unit,
          "Ecowitt",
        ].join(","),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "inori-" + data.source + "-" + metric + "-" + period + ".csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      {large && (
        <PageHeading
          eyebrow={t("historicalHeading")}
          title={t("historicalData")}
          subtitle={t("historicalSubtitle")}
        >
          <button
            className="btn"
            onClick={exportCsv}
            disabled={!values.length || !!error}
          >
            <Download size={15} />
            {t("exportCsv")}
          </button>
        </PageHeading>
      )}
      <section id="analysis" className={"panel analysis" + (large ? " large" : "")}>
        <div className="analysis-header">
          <div>
            <h2>{t(large ? "measurementHistory" : "historicalAnalysis")}</h2>
            <p>
              {t(metric)} · {t(timeLabels[period])}
            </p>
          </div>
          <div className="controls">
            <select
              aria-label={t("weatherParameter")}
              value={metric}
              onChange={(e) => {
                const value = e.target.value;
                if (isMetric(value)) selectMetric(value);
              }}
            >
              {Object.keys(metrics).filter(isMetric).map((key) => (
                <option key={key} value={key}>
                  {t(key)}
                </option>
              ))}
            </select>
            <div className="seg" role="group" aria-label={t("timeRange")}>
              {periods.map((p) => (
                <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>
                  {t(periodLabels[p])}
                </button>
              ))}
            </div>
          </div>
        </div>
        {error && (
          <p className="inline-error" role="alert">
            {t("historyUnavailable")} · {translateError(error, t)}
          </p>
        )}
        {data?.archive_error && (
          <p className="inline-error" role="alert">
            {t("archiveDelayed")} · {translateError(data.archive_error, t)}
          </p>
        )}
        <div className="analysis-body">
          <div className="chart-area">
            {data && values.length ? (
              <Chart
                rows={records}
                metric={metric}
                period={period}
                units={profile.units}
                zone={zone}
              />
            ) : (
              <div className="chart-state" role="status">
                {t(error
                  ? "noChart"
                  : data
                    ? "emptyParameter"
                    : "loadingObservations")}
              </div>
            )}
          </div>
          <div className="chart-summary">
            {stats.map(([label, value]) => (
              <div className="stat" key={label}>
                <span>{label}</span>
                <strong>
                  {typeof value === "string" ? value : format.format(value)}
                  <small>{typeof value !== "string" && format.unit}</small>
                </strong>
              </div>
            ))}
          </div>
        </div>
        <footer className="chart-foot">
          <span>
            {samplingLabel(t, data)} · {t("observationsCount", { n: values.length })}
          </span>
          <span>
            {t("stationData")} · {zoneLabel}
          </span>
        </footer>
      </section>
      {large && <RecordTable data={data} records={records} metric={metric} error={error} />}
    </>
  );
}
function isMetric(value: string): value is Metric {
  return Object.hasOwn(metrics, value);
}
export function HistoryPage() {
  const [metric, setMetric] = useState<Metric>("temperature");
  return <HistoryPanel large metric={metric} selectMetric={setMetric} />;
}
