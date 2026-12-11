"use client";
import { useState } from "react";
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
import type { History, Metric, Period } from "@/lib/models";
import { useResource } from "@/lib/use-resource";
import { PageHeading } from "./brand";
import { useWorkspace } from "./session";

const Chart = dynamic(() => import("./history-chart").then((m) => m.HistoryChart), {
  ssr: false,
  loading: () => <div className="chart-state">Loading chart…</div>,
});
const periods: Period[] = ["24h", "7d", "30d"];
function statistics(metric: Metric, values: number[]) {
  const mean = average(values);
  if (metric === "direction") {
    const sin = average(values.map((v) => Math.sin((v * Math.PI) / 180))) ?? 0;
    const cos = average(values.map((v) => Math.cos((v * Math.PI) / 180))) ?? 0;
    const angle =
      Math.hypot(sin, cos) < 0.0001 ? null : ((Math.atan2(sin, cos) * 180) / Math.PI + 360) % 360;
    return [
      ["Mean bearing", angle],
      ["Latest bearing", values.at(-1)],
      ["Direction", angle == null ? "—" : compassPoint(angle)],
    ] as const;
  }
  const minimum = values.length ? Math.min(...values) : null;
  const maximum = values.length ? Math.max(...values) : null;
  return metric === "rain"
    ? ([
        ["Lowest observed", minimum],
        ["Latest observed", values.at(-1)],
        ["Peak accumulation", maximum],
      ] as const)
    : ([
        ["Minimum", minimum],
        ["Average", mean],
        ["Maximum", maximum],
      ] as const);
}

function RecordTable({ data, metric, error }: { data?: History; metric: Metric; error?: string }) {
  const { profile } = useWorkspace();
  const zone = profile.timezone;
  const format = display(metric, profile.units);
  const zoneLabel = zoneLabels[zone];
  return (
    <section className="panel table-panel">
      <div className="table-header">
        <h2>Observation records</h2>
        <span>{data ? data.interval_minutes + "-minute samples" : "—"}</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Time ({zoneLabel})</th>
              <th>{metrics[metric].label}</th>
              <th>Unit</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows
              .slice(-12)
              .reverse()
              .map((row) => (
                <tr key={row.at}>
                  <td>
                    {date(row.at, zone)} · {clock(row.at, zone)}
                  </td>
                  <td className="num">{format.format(row.values[metric])}</td>
                  <td>{format.unit || "Index"}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <footer className="table-meta">
        {data
          ? "Latest " +
            Math.min(data.rows.length, 12) +
            " of " +
            data.rows.length +
            " samples. CSV includes the selected period."
          : error || "Loading records…"}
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
  const { profile, revision, snapshot } = useWorkspace();
  const [period, setPeriod] = useState<Period>("24h");
  const useDay = !large && period === "24h";
  const response = useResource<History>(
    useDay ? null : "/weather/history?period=" + period,
    revision,
    60000,
  );
  const data = useDay ? day : response?.value;
  const error = useDay ? dayError : response?.error;
  const format = display(metric, profile.units);
  const zone = profile.timezone;
  const zoneLabel = zoneLabels[zone];
  const values = numeric(data?.rows.map((row) => row.values[metric]) ?? []);
  const stats = statistics(metric, values);
  const source = data?.source ?? snapshot?.status.source;
  const resolution = data ? data.interval_minutes + "-minute samples" : "—";
  function exportCsv() {
    if (!data || !source) return;
    const lines = [
      ["timestamp_utc", "local_time_" + zoneLabel, "parameter", "value", "unit", "source"].join(
        ",",
      ),
      ...data.rows.map((row) =>
        [
          new Date(row.at * 1000).toISOString(),
          date(row.at, zone) + " " + clock(row.at, zone),
          metric,
          format.convert(row.values[metric])?.toFixed(format.digits) ?? "",
          format.unit,
          source === "mock" ? "DEMO DATA" : "Ecowitt",
        ].join(","),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "inori-" + source + "-" + metric + "-" + period + ".csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      {large && (
        <PageHeading
          eyebrow="Station 01 / Observations"
          title="Historical data"
          subtitle="Explore station measurements by parameter and period."
        >
          <button
            className="btn"
            onClick={exportCsv}
            disabled={!values.length || !source || !!error}
          >
            <Download size={15} />
            Export CSV
          </button>
        </PageHeading>
      )}
      <section id="analysis" className={"panel analysis" + (large ? " large" : "")}>
        <div className="analysis-header">
          <div>
            <h2>{large ? "Measurement history" : "Historical analysis"}</h2>
            <p>
              {metrics[metric].label} · Last{" "}
              {period === "24h" ? "24 hours" : period === "7d" ? "7 days" : "30 days"}
            </p>
          </div>
          <div className="controls">
            <select
              aria-label="Weather parameter"
              value={metric}
              onChange={(e) => {
                const value = e.target.value;
                if (isMetric(value)) selectMetric(value);
              }}
            >
              {Object.entries(metrics).map(([key, m]) => (
                <option key={key} value={key}>
                  {m.label}
                </option>
              ))}
            </select>
            <div className="seg" role="group" aria-label="Time range">
              {periods.map((p) => (
                <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
        {error && (
          <p className="inline-error" role="alert">
            History unavailable · {error}
          </p>
        )}
        <div className="analysis-body">
          <div className="chart-area">
            {data && values.length ? (
              <Chart
                rows={data.rows}
                metric={metric}
                period={period}
                units={profile.units}
                zone={zone}
              />
            ) : (
              <div className="chart-state" role="status">
                {error
                  ? "No chart available"
                  : data
                    ? "No observations for this parameter."
                    : "Loading observations…"}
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
            {resolution} · {values.length} observations
          </span>
          <span>
            {source === "mock" ? "DEMO DATA" : "Station data"} · {zoneLabel}
          </span>
        </footer>
      </section>
      {large && <RecordTable data={data} metric={metric} error={error} />}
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
