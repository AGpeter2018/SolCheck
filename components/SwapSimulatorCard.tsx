"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Loader2,
  ShieldAlert,
} from "@/components/Icons";
import { formatUsdCompact } from "@/lib/client-utils";
import { simulateSwapImpact } from "@/lib/risk-engine";
import type { JupiterQuoteCheck, TokenCheckReport } from "@/lib/types";

interface SwapSimulatorCardProps {
  report: TokenCheckReport;
}

const PRESET_AMOUNTS = [50, 250, 1000, 5000];

export function SwapSimulatorCard({ report }: SwapSimulatorCardProps) {
  const [swapUsd, setSwapUsd] = useState<number>(250);
  const [quote, setQuote] = useState<JupiterQuoteCheck | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);

  const topPool = report.pools[0] ?? null;
  const effectiveReserve = topPool?.reserveUsd ?? report.totalReserveUsd;
  const simulation = simulateSwapImpact(swapUsd, effectiveReserve);

  useEffect(() => {
    if (!swapUsd || swapUsd <= 0) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingQuote(true);
      try {
        const params = new URLSearchParams({
          outputMint: report.address,
          usdAmount: String(swapUsd),
        });
        if (report.decimals !== null) {
          params.set("decimals", String(report.decimals));
        }
        if (report.priceUsd !== null) {
          params.set("coingeckoPriceUsd", String(report.priceUsd));
        }

        const res = await fetch(`/api/quote?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as JupiterQuoteCheck;
          setQuote(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setLoadingQuote(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [report.address, report.decimals, report.priceUsd, swapUsd]);

  const badgeStyle = {
    "Low Impact": "bg-emerald-100 text-emerald-800 border-emerald-200",
    "Moderate Slippage": "bg-amber-100 text-amber-800 border-amber-200",
    "High Slippage": "bg-rose-100 text-rose-800 border-rose-200",
    Illiquid: "bg-rose-100 text-rose-800 border-rose-200",
  }[simulation.riskLabel];

  const guardStyles = quote
    ? {
        ALIGNED: {
          box: "border-emerald-200 bg-emerald-50/70 text-emerald-950",
          Icon: CheckCircle2,
          iconColor: "text-emerald-600",
        },
        CAUTION: {
          box: "border-amber-200 bg-amber-50/70 text-amber-950",
          Icon: AlertTriangle,
          iconColor: "text-amber-600",
        },
        BLOCKED_WARNING: {
          box: "border-rose-200 bg-rose-50/70 text-rose-950",
          Icon: ShieldAlert,
          iconColor: "text-rose-600",
        },
      }[quote.guardStatus]
    : null;

  const isUnsafeToProceed =
    report.verdict === "HIGH_RISK" || quote?.guardStatus === "BLOCKED_WARNING";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <ArrowRightLeft className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Before You Swap — Price & Slippage Guard
            </h3>
            <p className="text-xs text-slate-500">
              Compares CoinGecko spot price against live Jupiter routing on{" "}
              {topPool ? `${topPool.dex} (${topPool.name})` : "Solana DEXs"}.
            </p>
          </div>
        </div>
        <span
          className={`self-start sm:self-center rounded-full border px-3 py-1 text-xs font-bold ${badgeStyle}`}
        >
          {simulation.riskLabel}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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

      {/* CoinGecko Pool Depth Estimate */}
      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Gauge className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {simulation.plainEnglish}
          </p>
        </div>
        <div className="shrink-0 text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200">
          <div className="text-[11px] text-slate-500">Pool Depth Est.</div>
          <div className="text-sm font-bold font-mono text-slate-900">
            ~{simulation.estimatedImpactPct.toFixed(2)}%{" "}
            <span className="text-xs font-normal text-slate-400">
              ({formatUsdCompact(effectiveReserve)})
            </span>
          </div>
        </div>
      </div>

      {/* Live Jupiter Quote Comparison */}
      {loadingQuote && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex items-center gap-2.5 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Fetching live USDC → {report.symbol} swap quote from Jupiter...</span>
        </div>
      )}

      {!loadingQuote && quote && guardStyles && (
        <div className={`rounded-xl border p-4 ${guardStyles.box}`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <guardStyles.Icon
                className={`h-4 w-4 mt-0.5 shrink-0 ${guardStyles.iconColor}`}
              />
              <div>
                <div className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Live Jupiter Quote Guard
                </div>
                <p className="text-sm font-bold mt-0.5">{quote.guardHeadline}</p>
                <p className="text-xs opacity-85 mt-1 leading-relaxed">
                  {quote.guardDetail}
                </p>

                {!quote.noRoute && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    {quote.tokensOut !== null && (
                      <span>
                        Est. Received:{" "}
                        <strong className="font-mono">
                          {quote.tokensOut.toLocaleString(undefined, {
                            maximumFractionDigits: 4,
                          })}{" "}
                          {report.symbol}
                        </strong>
                      </span>
                    )}
                    {quote.impliedPriceUsd !== null && (
                      <span>
                        Jupiter Price:{" "}
                        <strong className="font-mono">
                          {formatUsdCompact(quote.impliedPriceUsd)}
                        </strong>
                      </span>
                    )}
                    {quote.jupiterPriceImpactPct !== null && (
                      <span>
                        Route Impact:{" "}
                        <strong className="font-mono">
                          {quote.jupiterPriceImpactPct.toFixed(2)}%
                        </strong>
                      </span>
                    )}
                    {quote.routeLabels.length > 0 && (
                      <span>
                        Via:{" "}
                        <strong className="font-semibold">
                          {quote.routeLabels.slice(0, 3).join(" → ")}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {!quote.noRoute && (
              <a
                href={quote.jupiterSwapUrl}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shrink-0 transition-colors ${
                  isUnsafeToProceed
                    ? "bg-rose-600 text-white hover:bg-rose-700"
                    : "bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                <span>
                  {isUnsafeToProceed
                    ? "Swap Anyway on Jupiter"
                    : "Proceed to Swap on Jupiter"}
                </span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
