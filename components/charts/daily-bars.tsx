"use client";

import { useState } from "react";

export interface DailyPoint {
  day: string; // YYYY-MM-DD
  value: number;
}

/**
 * Single-series daily bar chart: one hue, thin bars with 4px rounded data-ends
 * anchored to the baseline, 2px gaps, recessive grid, per-bar hover tooltip
 * and an accessible table fallback.
 */
export function DailyBars({ points, locale, label }: { points: DailyPoint[]; locale: string; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.value));
  const niceMax = Math.ceil(max / 5) * 5 || 5;
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts }).format(new Date(d + "T00:00:00Z"));
  const peak = points.reduce((best, p, i) => (p.value > (points[best]?.value ?? -1) ? i : best), 0);

  return (
    <figure className="relative">
      <div className="relative h-44" onMouseLeave={() => setHover(null)}>
        {/* Recessive grid: baseline + mid + top */}
        {[0, 0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-line/70" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2.5 right-0 bg-surface pl-1 text-[10px] text-subtle tabular-nums">{Math.round(niceMax * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 right-6 flex items-end gap-[2px]">
          {points.map((p, i) => (
            <div
              key={p.day}
              className="relative flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              tabIndex={0}
              aria-label={`${fmt(p.day, { dateStyle: "medium" })}: ${p.value}`}
            >
              <div
                className="w-full rounded-t-[4px] bg-primary transition-opacity"
                style={{ height: `${(p.value / niceMax) * 100}%`, minHeight: p.value > 0 ? 3 : 0, opacity: hover === null || hover === i ? 1 : 0.45 }}
              />
              {i === peak && p.value > 0 && hover === null && (
                <span className="absolute left-1/2 -translate-x-1/2 text-[10px] font-medium text-muted tabular-nums" style={{ bottom: `calc(${(p.value / niceMax) * 100}% + 4px)` }}>
                  {p.value}
                </span>
              )}
            </div>
          ))}
        </div>
        {hover !== null && points[hover] && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-card"
            style={{ left: `calc(${((hover + 0.5) / points.length) * 100}% - ${((hover + 0.5) / points.length) * 24}px)`, top: -8 }}
          >
            <div className="text-muted">{fmt(points[hover].day, { weekday: "short", day: "numeric", month: "short" })}</div>
            <div className="font-semibold text-fg tabular-nums">{points[hover].value} {label}</div>
          </div>
        )}
      </div>
      <div className="mt-2 flex justify-between pr-6 text-[10px] text-subtle">
        <span>{points[0] && fmt(points[0].day, { day: "numeric", month: "short" })}</span>
        <span>{points.at(-1) && fmt(points.at(-1)!.day, { day: "numeric", month: "short" })}</span>
      </div>
      <details className="mt-2 text-xs text-muted">
        <summary className="cursor-pointer select-none">Ver como tabela</summary>
        <table className="mt-2 w-full">
          <tbody>
            {points.filter((p) => p.value > 0).map((p) => (
              <tr key={p.day}>
                <td className="py-0.5">{fmt(p.day, { dateStyle: "medium" })}</td>
                <td className="py-0.5 text-right tabular-nums">{p.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
