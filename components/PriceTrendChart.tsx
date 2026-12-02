"use client";

import { Activity } from "@/components/Icons";
import { formatUsdCompact } from "@/lib/client-utils";
import type { PriceTrendSummary } from "@/lib/types";

interface PriceTrendChartProps {
  trend: PriceTrendSummary;
  symbol: string;
}

export function PriceTrendChart({ trend, symbol }: PriceTrendChartProps) {
  const { points, changePct, highUsd, lowUsd, timeframeLabel, headline } = trend;
  if (points.length < 2) return null;

  const width = 560;
  const height = 120;
  const padX = 4;
  const padY = 10;

  const closes = points.map((p) => p.close);
  const minVal = Math.min(...closes);
  const maxVal = Math.max(...closes);
  const span = maxVal - minVal || minVal * 0.01 || 1;

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * (width - padX * 2);
    const y =
      height - padY - ((p.close - minVal) / span) * (height - padY * 2);
    return { x, y };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${height} L${coords[0].x.toFixed(1)},${height} Z`;

  const isPositive = changePct >= 0;
  const strokeColor = isPositive ? "#10b981" : "#ef4444";
  const gradientId = `trend-grad-${isPositive ? "up" : "down"}`;

  return (
    <div className="mt-5 rounded-xl border border-slate-200/80 bg-white/90 p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-slate-500" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {timeframeLabel} Price Trend ({symbol})
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              isPositive
                ? "bg-emerald-100 text-emerald-800"
                : "bg-rose-100 text-rose-800"
            }`}
          >
            {isPositive ? "+" : ""}
            {changePct.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono">
          <span>7d Low: {formatUsdCompact(lowUsd)}</span>
          <span>•</span>
          <span>7d High: {formatUsdCompact(highUsd)}</span>
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-24 sm:h-28 overflow-visible"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${timeframeLabel} price trend chart for ${symbol}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradientId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <p className="mt-2 text-xs text-slate-600">{headline}</p>
    </div>
  );
}
