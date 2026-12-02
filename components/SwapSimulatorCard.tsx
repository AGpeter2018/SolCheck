"use client";

import { useState } from "react";
import { ArrowRightLeft, Gauge } from "@/components/Icons";
import { formatUsdCompact, simulateSwapImpact } from "@/lib/risk-engine";
import type { TokenCheckReport } from "@/lib/types";

interface SwapSimulatorCardProps {
  report: TokenCheckReport;
}

const PRESET_AMOUNTS = [50, 250, 1000, 5000];

export function SwapSimulatorCard({ report }: SwapSimulatorCardProps) {
  const [swapUsd, setSwapUsd] = useState<number>(250);

  const topPool = report.pools[0] ?? null;
  const effectiveReserve = topPool?.reserveUsd ?? report.totalReserveUsd;
  const simulation = simulateSwapImpact(swapUsd, effectiveReserve);

  const badgeStyle = {
    "Low Impact": "bg-emerald-100 text-emerald-800 border-emerald-200",
    "Moderate Slippage": "bg-amber-100 text-amber-800 border-amber-200",
    "High Slippage": "bg-rose-100 text-rose-800 border-rose-200",
    Illiquid: "bg-rose-100 text-rose-800 border-rose-200",
  }[simulation.riskLabel];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <ArrowRightLeft className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Before You Swap — Trade Size Impact Simulator
            </h3>
            <p className="text-xs text-slate-500">
              See how much slippage your trade might face on{" "}
              {topPool ? `${topPool.dex} (${topPool.name})` : "top Solana pools"}.
            </p>
          </div>
        </div>
        <span
          className={`self-start sm:self-center rounded-full border px-3 py-1 text-xs font-bold ${badgeStyle}`}
        >
          {simulation.riskLabel}
        </span>
      </div>

      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
            $
          </span>
          <input
            type="number"
            min={1}
            step={50}
            value={swapUsd || ""}
            onChange={(e) => setSwapUsd(Math.max(0, Number(e.target.value)))}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-7 pr-14 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            placeholder="250"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
            USD
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESET_AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setSwapUsd(amt)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                swapUsd === amt
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              ${amt.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Gauge className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {simulation.plainEnglish}
          </p>
        </div>
        <div className="shrink-0 text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200">
          <div className="text-[11px] text-slate-500">Est. Price Impact</div>
          <div className="text-sm font-bold font-mono text-slate-900">
            ~{simulation.estimatedImpactPct.toFixed(2)}%{" "}
            <span className="text-xs font-normal text-slate-400">
              (Pool: {formatUsdCompact(effectiveReserve)})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
