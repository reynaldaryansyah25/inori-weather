import { compassPoint, date, display, metrics, numeric } from "@/lib/metrics";
import type { Metric, Observation, Units } from "@/lib/models";
import { locales } from "@/lib/i18n";
import { useWorkspace } from "./session";

export function Spark({
  rows,
  metric,
  label,
}: {
  rows: Observation[];
  metric: Metric;
  label: string;
}) {
  const { t } = useWorkspace();
  const samples = rows.filter((row) => Object.hasOwn(row.values, metric));
  const values = samples.map((row) => row.values[metric]);
  const valid = numeric(values);
  if (!valid.length) return <div className="spark empty-spark">{t("emptyObservations")}</div>;
  const lo = Math.min(...valid),
    hi = Math.max(...valid);
  const start = samples[0].at;
  const duration = Math.max(1, samples[samples.length - 1].at - start);
  const x = (i: number) => 2 + ((samples[i].at - start) * 296) / duration;
  const y = (n: number) => (hi === lo ? 24 : 43 - ((n - lo) / (hi - lo)) * 37);
  const path = values
    .map((v, i) =>
      v == null
        ? ""
        : (i === 0 || values[i - 1] == null ? "M" : "L") + x(i).toFixed(2) + " " + y(v).toFixed(2),
    )
    .join(" ");
  return (
    <svg
      className="spark"
      viewBox="0 0 300 48"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {[10, 26, 43].map((v) => (
        <path
          key={v}
          d={"M0 " + v + "H300"}
          fill="none"
          stroke="var(--border)"
          strokeDasharray="3 5"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path
        d={path}
        fill="none"
        stroke={`var(${metrics[metric].colorToken})`}
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function RainChart({
  days,
  units,
}: {
  days: { at: number; value: number | null; isToday: boolean }[];
  units: Units;
}) {
  const { profile: { language }, t } = useWorkspace();
  const format = display("rain", units, language);
  const stationWeekday = new Intl.DateTimeFormat(locales[language], {
    weekday: "short",
    timeZone: "Asia/Jakarta",
  });
  const peak = Math.max(0, ...numeric(days.map((day) => day.value)));
  return (
    <figure className="rain-chart">
      <figcaption className="spark-caption">
        <span>{t("dailyRain")}</span>
        <span>{format.unit}</span>
      </figcaption>
      <ol aria-label={t("dailyRainLabel")}>
        {days.map(({ at, value, isToday }) => {
          const weekday = stationWeekday.format(at * 1000);
          const amount =
            value == null ? t("noObservation") : format.format(value) + " " + format.unit;
          const day = date(at, "Asia/Jakarta", true, language);
          const description = weekday + ", " + day + " · " + amount;
          return (
            <li key={at} aria-current={isToday ? "date" : undefined} title={description}>
              <span className="rain-track" aria-hidden="true">
                {value == null ? (
                  "—"
                ) : (
                  <i style={{ height: (peak ? (value / peak) * 100 : 0) + "%" }} />
                )}
              </span>
              <span>{weekday}</span>
              {isToday && <strong>{t("today")}</strong>}
              <span className="sr-only">
                {day} · {amount}
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
export function Compass({ degrees }: { degrees?: number | null }) {
  const { t } = useWorkspace();
  const bearing = degrees == null ? null : ((Math.round(degrees) % 360) + 360) % 360;
  return (
    <figure className="wind-bearing">
      <svg className="compass" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="42" fill="var(--dial-surface)" stroke="var(--control-border)" />
        <circle cx="60" cy="60" r="30" fill="none" stroke="var(--border)" />
        {Array.from({ length: 36 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + i * 10 + " 60 60)"}
            d={"M60 18v" + (i % 9 === 0 ? 8 : i % 3 === 0 ? 5 : 3)}
            stroke={i % 9 === 0 ? "var(--text-secondary)" : "var(--control-border)"}
          />
        ))}
        <g fill="var(--text-secondary)" fontFamily="var(--mono)" fontSize="10" textAnchor="middle">
          <text x="60" y="12" fontWeight="bold" fill="var(--wind-label)">
            N
          </text>
          <text x="110" y="64">
            E
          </text>
          <text x="60" y="116">
            S
          </text>
          <text x="10" y="64">
            W
          </text>
        </g>
        {degrees != null && (
          <g transform={"rotate(" + degrees + " 60 60)"}>
            <path d="M60 24 51 62 60 59 69 62Z" fill="var(--chart-wind)" />
            <path d="M60 94 51 62 60 59 69 62Z" fill="var(--control-border)" />
            <circle cx="60" cy="60" r="3.1" fill="var(--text-primary)" stroke="var(--dial-surface)" />
          </g>
        )}
      </svg>
      <figcaption>
        {t("windFrom")}{" "}
        <strong>{bearing == null ? "—" : compassPoint(bearing) + " · " + bearing + "°"}</strong>
      </figcaption>
    </figure>
  );
}
