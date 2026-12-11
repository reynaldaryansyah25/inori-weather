import { compassPoint, date, display, numeric } from "@/lib/metrics";
import type { Units } from "@/lib/models";

export function Spark({
  values,
  color,
  label,
}: {
  values: (number | null | undefined)[];
  color: string;
  label: string;
}) {
  const valid = numeric(values);
  if (!valid.length) return <div className="spark empty-spark">No observations</div>;
  const lo = Math.min(...valid),
    hi = Math.max(...valid);
  const x = (i: number) => 2 + (i * 296) / Math.max(1, values.length - 1);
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
          stroke="var(--line)"
          strokeDasharray="3 5"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
const stationWeekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "Asia/Jakarta",
});

export function RainChart({
  days,
  units,
}: {
  days: { at: number; value: number | null; isToday: boolean }[];
  units: Units;
}) {
  const format = display("rain", units);
  const peak = Math.max(0, ...numeric(days.map((day) => day.value)));
  return (
    <figure className="rain-chart">
      <figcaption className="spark-caption">
        <span>Daily rainfall / 7 d · WIB</span>
        <span>{format.unit}</span>
      </figcaption>
      <ol aria-label="Daily observed rainfall, seven station days">
        {days.map(({ at, value, isToday }) => {
          const weekday = stationWeekday.format(at * 1000);
          const amount =
            value == null ? "No observation" : format.format(value) + " " + format.unit;
          const description = weekday + ", " + date(at, "Asia/Jakarta") + " · " + amount;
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
              {isToday && <strong>Today</strong>}
              <span className="sr-only">
                {date(at, "Asia/Jakarta")} · {amount}
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
export function Compass({ degrees }: { degrees?: number | null }) {
  const bearing = degrees == null ? null : ((Math.round(degrees) % 360) + 360) % 360;
  return (
    <figure className="wind-bearing">
      <svg className="compass" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="42" fill="var(--dial)" stroke="var(--border)" />
        <circle cx="60" cy="60" r="30" fill="none" stroke="var(--line)" />
        {Array.from({ length: 36 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + i * 10 + " 60 60)"}
            d={"M60 18v" + (i % 9 === 0 ? 8 : i % 3 === 0 ? 5 : 3)}
            stroke={i % 9 === 0 ? "var(--muted)" : "var(--faint)"}
          />
        ))}
        <g fill="var(--muted)" fontFamily="Consolas, monospace" fontSize="10" textAnchor="middle">
          <text x="60" y="12" fontWeight="bold" fill="var(--cyan)">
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
            <path d="M60 24 51 62 60 59 69 62Z" fill="var(--cyan)" />
            <path d="M60 94 51 62 60 59 69 62Z" fill="var(--faint)" />
            <circle cx="60" cy="60" r="3.1" fill="var(--text)" stroke="var(--dial)" />
          </g>
        )}
      </svg>
      <figcaption>
        Wind from{" "}
        <strong>{bearing == null ? "—" : compassPoint(bearing) + " · " + bearing + "°"}</strong>
      </figcaption>
    </figure>
  );
}
