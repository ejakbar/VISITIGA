"use client";

import { BarChart3 } from "lucide-react";

export interface ChartSegment {
  label: string;
  value: number;
  color: string;
  hint?: string;
}

export interface DailySeriesPoint {
  label: string;
  primary: number;
  secondary: number;
}

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)] flex flex-col";

export function DonutChartCard({
  title,
  subtitle,
  centerLabel,
  segments,
  emptyText = "Belum ada data untuk ditampilkan.",
}: {
  title: string;
  subtitle?: string;
  centerLabel: string;
  segments: ChartSegment[];
  emptyText?: string;
}) {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className={cardClass}>
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#141c27]">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-[#555d68]">{subtitle}</p>
          )}
        </div>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#f8f9ff] text-[#555d68]">
          <BarChart3 className="h-3.5 w-3.5" />
        </span>
      </div>

      {total === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8 text-center text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center gap-4 sm:flex-row">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="13"
              />
              {segments.map((seg) => {
                if (seg.value <= 0) return null;
                const fraction = seg.value / total;
                const dash = fraction * circumference;
                const gap = circumference - dash;
                const offset = -cumulativeOffset;
                cumulativeOffset += dash;
                return (
                  <circle
                    key={seg.label}
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="13"
                    strokeDasharray={`${dash} ${gap}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                  >
                    <title>
                      {seg.label}: {seg.value} ({Math.round(fraction * 100)}%)
                    </title>
                  </circle>
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-lg font-extrabold leading-none text-[#141c27]">
                {total}
              </span>
              <span className="mt-0.5 font-mono text-[9.5px] font-bold tracking-wider text-[#555d68] uppercase">
                {centerLabel}
              </span>
            </div>
          </div>

          <div className="w-full flex-1 space-y-2">
            {segments.map((seg) => {
              const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
              return (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate font-medium text-[#141c27]">
                      {seg.label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px]">
                    <strong className="text-[#141c27]">{seg.value}</strong>
                    <span className="text-slate-400">({pct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function HorizontalBarChartCard({
  title,
  subtitle,
  items,
  unit = "",
  emptyText = "Belum ada data untuk ditampilkan.",
}: {
  title: string;
  subtitle?: string;
  items: ChartSegment[];
  unit?: string;
  emptyText?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((acc, i) => acc + Math.max(0, i.value), 0);

  return (
    <div className={cardClass}>
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#141c27]">{title}</h3>
        {subtitle && (
          <p className="mt-0.5 text-[11px] text-[#555d68]">{subtitle}</p>
        )}
      </div>

      {total === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8 text-center text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="flex-1 space-y-3">
          {items.map((item) => {
            const widthPct = Math.round((item.value / maxVal) * 100);
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-semibold text-[#141c27]">
                    {item.label}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-[#141c27]">
                    {item.value}
                    {unit ? ` ${unit}` : ""}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${item.value > 0 ? Math.max(4, widthPct) : 0}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
                {item.hint && (
                  <p className="text-[10.5px] text-[#555d68]">{item.hint}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DualBarTrendCard({
  title,
  subtitle,
  points,
  primaryLabel,
  secondaryLabel,
  primaryColor = "#10b981",
  secondaryColor = "#f25f22",
}: {
  title: string;
  subtitle?: string;
  points: DailySeriesPoint[];
  primaryLabel: string;
  secondaryLabel: string;
  primaryColor?: string;
  secondaryColor?: string;
}) {
  const maxVal = Math.max(
    1,
    ...points.flatMap((p) => [p.primary, p.secondary]),
  );

  return (
    <div className={cardClass}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#141c27]">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-[#555d68]">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-[#555d68]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: primaryColor }}
            />
            {primaryLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: secondaryColor }}
            />
            {secondaryLabel}
          </span>
        </div>
      </div>

      <div className="flex flex-1 items-end gap-2 pt-2">
        {points.map((pt) => {
          const h1 = pt.primary > 0 ? Math.max(8, Math.round((pt.primary / maxVal) * 92)) : 0;
          const h2 = pt.secondary > 0 ? Math.max(8, Math.round((pt.secondary / maxVal) * 92)) : 0;
          return (
            <div
              key={pt.label}
              className="flex flex-1 flex-col items-center gap-1.5"
              title={`${pt.label}: ${primaryLabel} ${pt.primary}, ${secondaryLabel} ${pt.secondary}`}
            >
              <div className="flex h-24 w-full items-end justify-center gap-1 rounded-lg bg-[#f8f9ff] px-1 pt-2">
                <div
                  className="w-2.5 rounded-t-sm transition-all duration-500"
                  style={{
                    height: `${h1}%`,
                    backgroundColor: primaryColor,
                  }}
                />
                <div
                  className="w-2.5 rounded-t-sm transition-all duration-500"
                  style={{
                    height: `${h2}%`,
                    backgroundColor: secondaryColor,
                  }}
                />
              </div>
              <span className="font-mono text-[10px] font-semibold text-[#555d68]">
                {pt.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
