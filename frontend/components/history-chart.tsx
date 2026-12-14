"use client";
import { useEffect, useRef } from "react";
import { init, use as registerCharts } from "echarts/core";
import { LineChart, BarChart, ScatterChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { Metric, Observation, Period, Units, Zone } from "@/lib/models";
import { useAppearance } from "./appearance";
import { useWorkspace } from "./session";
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
  const { profile: { language }, t } = useWorkspace();
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<ReturnType<typeof init> | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const element = host.current;
    const chart = init(element);
    instance.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
      instance.current = null;
    };
  }, []);

  useEffect(() => {
    const element = host.current;
    const chart = instance.current;
    if (!element || !chart) return;
    const format = display(metric, units, language);
    const bars = metric === "rate" || metric === "rain";
    const styles = getComputedStyle(element);
    const token = (name: string) => styles.getPropertyValue(name).trim();
    const color = token(metrics[metric].colorToken);
    const stamp = (ms: number) =>
      period === "24h" ? clock(ms / 1000, zone, false, language) : date(ms / 1000, zone, false, language);
    const points = rows.map((row) => [row.at * 1000, format.convert(row.values[metric])]);
    chart.setOption({
      animation: false,
      grid: { top: 23, left: 45, right: 16, bottom: 24 },
      textStyle: { fontFamily: token("--mono"), fontSize: 10 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: token("--surface"),
        borderColor: token("--control-border"),
        textStyle: { color: token("--text-primary"), fontSize: 12 },
        extraCssText: "box-shadow: none",
        axisPointer: {
          type: "line",
          lineStyle: { color: token("--control-border") },
          label: {
            color: token("--on-accent"),
            backgroundColor: token("--accent"),
            formatter: (p: { value: number }) =>
              date(p.value / 1000, zone, true, language) +
              " · " +
              clock(p.value / 1000, zone, period === "24h", language) +
              " " +
              zoneLabels[zone],
          },
        },
        valueFormatter: (n: number | null) =>
          n == null ? "—" : format.formatNumber(n) + " " + format.unit,
      },
      xAxis: {
        type: "time",
        min: "dataMin",
        max: "dataMax",
        splitNumber: element.clientWidth < 500 ? 3 : 6,
        axisLine: { lineStyle: { color: token("--control-border") } },
        axisTick: { show: false },
        axisLabel: { color: token("--text-secondary"), fontSize: 10, formatter: stamp, hideOverlap: true },
        splitLine: { show: true, lineStyle: { color: token("--divider-subtle") } },
      },
      yAxis: {
        type: "value",
        scale: !bars,
        name: format.unit,
        nameGap: 8,
        nameTextStyle: { color: token("--text-secondary"), fontSize: 10 },
        axisLabel: { color: token("--text-secondary"), fontSize: 10 },
        splitNumber: 4,
        splitLine: { lineStyle: { color: token("--border"), type: "dashed" } },
      },
      series: [
        {
          name: t(metric),
          type: metric === "direction" ? "scatter" : bars ? "bar" : "line",
          symbolSize: 3,
          data: points,
          showSymbol: points.length === 1,
          connectNulls: false,
          itemStyle: { color },
          lineStyle: { color, width: 2 },
          barMaxWidth: 14,
        },
      ],
    }, { replaceMerge: ["series"] });
  }, [rows, metric, period, units, zone, theme, language, t]);
  return (
    <div
      ref={host}
      className="history-canvas"
      role="img"
      aria-label={t("timeSeries", { label: t(metric) })}
    />
  );
}
