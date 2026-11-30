"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * Bars over time, one or two series. Series colours were checked with the dataviz
 * palette validator against the card surface (#191e3d, dark): lightness band,
 * chroma, CVD separation, normal-vision floor and contrast all pass.
 */
export const SERIES_COLORS = { blue: "#5b9bf5", green: "#3fa874" } as const;

type Series = { key: string; label: string; color: string };

export function TimeBars<T extends { label: string }>({
  data,
  series,
  caption,
  emptyText,
  format = (v: number) => String(v),
  height = 224,
}: {
  data: T[];
  series: Series[];
  caption: string;
  emptyText: string;
  format?: (v: number) => string;
  height?: number;
}) {
  const [table, setTable] = useState(false);
  const empty = data.every((d) => series.every((s) => Number((d as Record<string, unknown>)[s.key] ?? 0) === 0));
  const value = (d: T, key: string) => Number((d as Record<string, unknown>)[key] ?? 0);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
        {series.length > 1 &&
          series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </span>
          ))}
        <button type="button" onClick={() => setTable((t) => !t)} className="ml-auto text-rose hover:underline" aria-expanded={table}>
          {table ? "Show chart" : "Show as table"}
        </button>
      </div>
      {table ? (
        <div className="max-h-64 overflow-y-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="sticky top-0 bg-card text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Period</th>
                {series.map((s) => (
                  <th key={s.key} className="px-3 py-2 text-right font-medium">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular">
              {data.map((d) => (
                <tr key={d.label} className="border-t border-border/60">
                  <td className="px-3 py-1.5">{d.label}</td>
                  {series.map((s) => (
                    <td key={s.key} className="px-3 py-1.5 text-right">
                      {format(value(d, s.key))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : empty ? (
        <div className="grid place-items-center rounded-md border border-dashed border-border px-4 text-center text-sm text-muted-foreground" style={{ height }}>
          {emptyText}
        </div>
      ) : (
        <div style={{ height }} role="img" aria-label={caption}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke="rgb(214 208 255 / 0.08)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} tick={{ fill: "#aaa7c8", fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={44} tick={{ fill: "#aaa7c8", fontSize: 12 }} />
              <Tooltip
                cursor={{ fill: "rgb(214 208 255 / 0.06)" }}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm shadow-lg">
                      <p className="mb-1 font-medium">{label}</p>
                      {series.map((s) => (
                        <p key={s.key} className="flex items-center gap-2 text-muted-foreground">
                          <span className="size-2 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                          <span className="flex-1">{s.label}</span>
                          <span className="tabular text-foreground">{format(Number(payload.find((p) => p.dataKey === s.key)?.value ?? 0))}</span>
                        </p>
                      ))}
                    </div>
                  ) : null
                }
              />
              {series.map((s) => (
                <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={28} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
