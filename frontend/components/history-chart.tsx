"use client";
import { useEffect, useRef } from "react";
import { init, use as registerCharts } from "echarts/core";
import { LineChart, BarChart, ScatterChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { Metric, Observation, Period, Units, Zone } from "@/lib/models";
import { useAppearance } from "./appearance";
import { clock, date, display, metrics, zoneLabels } from "@/lib/metrics";

registerCharts([
  LineChart,
  BarChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  CanvasRenderer,
]);
interface Props {
  rows: Observation[];
  metric: Metric;
  period: Period;
  units: Units;
  zone: Zone;
}
export function HistoryChart({ rows, metric, period, units, zone }: Props) {
  const { theme } = useAppearance();
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const element = host.current;
    const chart = init(element);
    const format = display(metric, units);
    const bars = metric === "rate" || metric === "rain";
    const styles = getComputedStyle(element);
    const token = (name: string) => styles.getPropertyValue(name).trim();
    const color = token(metrics[metric].colorToken);
    const stamp = (ms: number) =>
      period === "24h" ? clock(ms / 1000, zone) : date(ms / 1000, zone, false);
    const points = rows.map((row) => [row.at * 1000, format.convert(row.values[metric])]);
    chart.setOption({
      animation: false,
      grid: { top: 23, left: 45, right: 16, bottom: 24 },
      textStyle: { fontFamily: "Consolas, monospace", fontSize: 10 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: token("--panel"),
        borderColor: token("--border"),
        textStyle: { color: token("--text"), fontSize: 12 },
        axisPointer: {
          type: "line",
          label: {
            formatter: (p: { value: number }) =>
              date(p.value / 1000, zone) +
              " · " +
              clock(p.value / 1000, zone) +
              " " +
              zoneLabels[zone],
          },
        },
        valueFormatter: (n: number | null) =>
          n == null ? "—" : n.toFixed(format.digits) + " " + format.unit,
      },
      xAxis: {
        type: "time",
        min: "dataMin",
        max: "dataMax",
        splitNumber: element.clientWidth < 500 ? 3 : 6,
        axisLine: { lineStyle: { color: token("--border") } },
        axisTick: { show: false },
        axisLabel: { color: token("--muted"), fontSize: 10, formatter: stamp, hideOverlap: true },
        splitLine: { show: true, lineStyle: { color: token("--line-soft") } },
      },
      yAxis: {
        type: "value",
        scale: !bars,
        name: format.unit,
        nameGap: 8,
        nameTextStyle: { color: token("--muted"), fontSize: 10 },
        axisLabel: { color: token("--muted"), fontSize: 10 },
        splitNumber: 4,
        splitLine: { lineStyle: { color: token("--line"), type: "dashed" } },
      },
      series: [
        {
          name: metrics[metric].label,
          type: metric === "direction" ? "scatter" : bars ? "bar" : "line",
          symbolSize: 3,
          data: points,
          showSymbol: false,
          connectNulls: false,
          itemStyle: { color },
          lineStyle: { color, width: 2 },
          barMaxWidth: 14,
        },
      ],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [rows, metric, period, units, zone, theme]);
  return (
    <div
      ref={host}
      className="history-canvas"
      role="img"
      aria-label={metrics[metric].label + " time series"}
    />
  );
}
