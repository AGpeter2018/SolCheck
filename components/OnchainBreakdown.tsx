"use client";

import { Activity, Droplets, ExternalLink, Globe, Users } from "@/components/Icons";
import { formatUsdCompact } from "@/lib/risk-engine";
import type { TokenCheckReport } from "@/lib/types";

interface OnchainBreakdownProps {
  report: TokenCheckReport;
}

export function OnchainBreakdown({ report }: OnchainBreakdownProps) {
  const { pools, holders, tradeFlow } = report;

  const buyVolPct = tradeFlow.buyPressurePct;
  const sellVolPct = Math.max(0, 100 - buyVolPct);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* 1. Liquidity Pools Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Top Solana Liquidity Pools
            </h3>
          </div>
          <span className="text-xs font-medium text-slate-400">
            {pools.length} found
          </span>
        </div>

        <div className="mt-4 space-y-2.5 flex-1">
          {pools.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No active DEX pools indexed for this token yet.
            </p>
          ) : (
            pools.slice(0, 4).map((pool) => (
              <div
                key={pool.address || pool.name}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 truncate">
                    {pool.name}
                  </span>
                  <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                    {pool.dex}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Liquidity</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {formatUsdCompact(pool.reserveUsd)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">24h Vol</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {formatUsdCompact(pool.volume24hUsd)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Pool Age</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {pool.ageDays !== null
                        ? pool.ageDays < 1
                          ? `${Math.max(1, Math.round(pool.ageDays * 24))}h`
                          : `${Math.floor(pool.ageDays)}d`
                        : "N/A"}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 2. Holder Concentration Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Holder Distribution
            </h3>
          </div>
          {holders.holderCount !== null && (
            <span className="text-xs font-semibold text-slate-500">
              {holders.holderCount.toLocaleString()} holders
            </span>
          )}
        </div>

        <div className="mt-4 flex-1">
          {holders.top10Pct !== null && (
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700">
                  Top 10 Wallets Share
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {holders.top10Pct.toFixed(1)}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    holders.top10Pct >= 65
                      ? "bg-rose-500"
                      : holders.top10Pct >= 35
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                  }`}
                  style={{ width: `${Math.min(100, holders.top10Pct)}%` }}
                />
              </div>
              {holders.restPct !== null && (
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>11–40: {((holders.top11To20Pct ?? 0) + (holders.top21To40Pct ?? 0)).toFixed(1)}%</span>
                  <span>Rest of holders: {holders.restPct.toFixed(1)}%</span>
                </div>
              )}
            </div>
          )}

          <div className="mt-3 space-y-1.5">
            {holders.topHolders.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                {report.apiMode === "demo"
                  ? "Detailed top-holder list unlocks with CoinGecko Analyst API key."
                  : "Top holder breakdown not available for this mint."}
              </p>
            ) : (
              holders.topHolders.slice(0, 5).map((h) => (
                <div
                  key={`${h.rank}-${h.address}`}
                  className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-b-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-mono text-slate-400 w-4">
                      #{h.rank}
                    </span>
                    <a
                      href={`https://solscan.io/account/${h.address}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-slate-700 hover:text-emerald-700 truncate"
                    >
                      {h.label || `${h.address.slice(0, 5)}...${h.address.slice(-4)}`}
                    </a>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {h.valueUsd !== null && (
                      <span className="text-[11px] text-slate-400 font-mono">
                        {formatUsdCompact(h.valueUsd)}
                      </span>
                    )}
                    <span className="font-mono font-semibold text-slate-800">
                      {h.percentage.toFixed(2)}%
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. Order Flow & Links Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Recent On-Chain Order Flow
              </h3>
            </div>
            <span className="text-xs font-medium text-slate-400">
              {tradeFlow.sampleCount} trades
            </span>
          </div>

          {tradeFlow.sampleCount > 0 ? (
            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-emerald-700">
                  Buys {buyVolPct.toFixed(0)}% ({tradeFlow.buyCount})
                </span>
                <span className="text-rose-700">
                  Sells {sellVolPct.toFixed(0)}% ({tradeFlow.sellCount})
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-rose-200 overflow-hidden flex">
                <div
                  className="h-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${buyVolPct}%` }}
                />
                <div
                  className="h-full bg-rose-500 transition-all duration-500"
                  style={{ width: `${sellVolPct}%` }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>Buy Vol: {formatUsdCompact(tradeFlow.buyVolumeUsd)}</span>
                <span>Sell Vol: {formatUsdCompact(tradeFlow.sellVolumeUsd)}</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Largest recent swap: {formatUsdCompact(tradeFlow.largestTradeUsd)}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500 py-4 text-center rounded-xl bg-slate-50 border border-slate-100">
              Recent trade stream not available for this token.
            </p>
          )}
        </div>

        {/* Verified Links */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-2">
            <Globe className="h-3.5 w-3.5 text-slate-400" />
            <span>Indexed Project Links</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {report.websites.slice(0, 2).map((site) => (
              <a
                key={site}
                href={site}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Website <ExternalLink className="h-3 w-3" />
              </a>
            ))}
            {report.twitterHandle && (
              <a
                href={`https://x.com/${report.twitterHandle.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                X / @{report.twitterHandle.replace(/^@/, "")}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {report.telegramHandle && (
              <a
                href={`https://t.me/${report.telegramHandle.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Telegram <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {report.websites.length === 0 &&
              !report.twitterHandle &&
              !report.telegramHandle && (
                <span className="text-xs text-slate-400">
                  No official website or social links found on CoinGecko.
                </span>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
