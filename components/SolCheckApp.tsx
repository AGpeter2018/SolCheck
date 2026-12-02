"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
} from "@/components/Icons";
import { formatUsdCompact, isValidSolanaAddressFormat } from "@/lib/client-utils";
import type { TokenCheckReport, TokenSearchResult } from "@/lib/types";
import { Navbar } from "./Navbar";
import { OnchainBreakdown } from "./OnchainBreakdown";
import { SafetyVerdictCard } from "./SafetyVerdictCard";
import { SwapSimulatorCard } from "./SwapSimulatorCard";
import { TokenAvatar } from "./TokenAvatar";

const QUICK_TOKENS = [
  {
    symbol: "SOL",
    name: "Wrapped SOL",
    address: "So11111111111111111111111111111111111111112",
  },
  {
    symbol: "JUP",
    name: "Jupiter",
    address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  },
  {
    symbol: "BONK",
    name: "Bonk",
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  },
  {
    symbol: "WIF",
    name: "dogwifhat",
    address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  },
  {
    symbol: "USDC",
    name: "USD Coin",
    address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  },
];

interface SolCheckAppProps {
  initialTokenAddress?: string;
}

export function SolCheckApp({ initialTokenAddress }: SolCheckAppProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialTokenAddress ?? "");
  const [searchResults, setSearchResults] = useState<TokenSearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [report, setReport] = useState<TokenCheckReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMissingKeyError, setIsMissingKeyError] = useState(false);

  const inspectToken = useCallback(async (address: string) => {
    const clean = address.trim();
    if (!clean) return;

    setLoadingReport(true);
    setErrorMsg(null);
    setIsMissingKeyError(false);
    setSearchResults([]);

    try {
      const res = await fetch(`/api/check/${encodeURIComponent(clean)}`);
      const data = await res.json();

      if (!res.ok) {
        setReport(null);
        setErrorMsg(data.error || "Could not analyze this token.");
        if (data.code === "API_KEY_MISSING") {
          setIsMissingKeyError(true);
        }
      } else {
        setReport(data as TokenCheckReport);
      }
    } catch {
      setReport(null);
      setErrorMsg("Network error while checking Solana token.");
    } finally {
      setLoadingReport(false);
    }
  }, []);

  useEffect(() => {
    const target =
      initialTokenAddress ||
      new URLSearchParams(window.location.search).get("token") ||
      "";
    if (!target || !isValidSolanaAddressFormat(target)) return;

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setQuery(target);
      void inspectToken(target);
    });

    return () => {
      cancelled = true;
    };
  }, [initialTokenAddress, inspectToken]);

  const navigateToToken = (address: string) => {
    const clean = address.trim();
    if (!clean) return;
    router.push(`/token/${encodeURIComponent(clean)}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim();
    if (!clean) return;

    if (isValidSolanaAddressFormat(clean)) {
      if (initialTokenAddress === clean) {
        await inspectToken(clean);
      } else {
        navigateToToken(clean);
      }
      return;
    }

    setSearching(true);
    setErrorMsg(null);
    setIsMissingKeyError(false);

    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Search failed.");
        if (data.code === "API_KEY_MISSING") {
          setIsMissingKeyError(true);
        }
        setSearchResults([]);
      } else {
        const list = (data.results ?? []) as TokenSearchResult[];
        setSearchResults(list);
        if (list.length === 0) {
          setErrorMsg(
            `No Solana tokens matched "${clean}". Try pasting the exact mint address.`
          );
        }
      }
    } catch {
      setErrorMsg("Network error searching Solana tokens.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar active="checker" />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 sm:py-10 space-y-7">
        {/* Hero Search Card */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 mb-3">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              <span>Plain-English Pre-Swap Safety Check</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Check any Solana token{" "}
              <span className="text-emerald-600">before you swap.</span>
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
              Paste a Solana mint address or search by name. SolCheck inspects creator authorities,
              DEX liquidity depth, whale concentration, and live buy/sell flow in seconds.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-6 flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Paste Solana mint address (e.g. JUPyiwr...) or search symbol (e.g. BONK)"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loadingReport || searching || !query.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
            >
              {loadingReport || searching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Check Safety</span>
                </>
              )}
            </button>
          </form>

          {/* Quick-Test Presets using Next.js Link */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400">
              Try a Solana token:
            </span>
            {QUICK_TOKENS.map((item) => (
              <Link
                key={item.address}
                href={`/token/${encodeURIComponent(item.address)}`}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  initialTokenAddress === item.address
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                }`}
              >
                {item.symbol}
              </Link>
            ))}
          </div>
        </section>

        {/* Search Results List */}
        {searchResults.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Select a Matching Solana Token
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {searchResults.map((token, idx) => (
                <Link
                  key={token.address}
                  href={`/token/${encodeURIComponent(token.address)}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-emerald-400 hover:bg-emerald-50/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TokenAvatar src={token.imageUrl} symbol={token.symbol} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 truncate">
                        <span className="truncate">{token.name}</span>
                        <span className="font-mono text-xs text-slate-500">
                          {token.symbol}
                        </span>
                        {idx === 0 && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                            Top Liquidity
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {token.address}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-bold text-slate-900">
                      {formatUsdCompact(token.priceUsd)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Liq {formatUsdCompact(token.reserveUsd)}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Error / API Key Setup Notice */}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-sm text-rose-900">
              <p className="font-bold">Unable to complete check</p>
              <p className="mt-1">{errorMsg}</p>
              {isMissingKeyError && (
                <div className="mt-3 rounded-xl bg-white/90 border border-rose-200 p-3 text-xs font-mono text-slate-700">
                  Add <span className="font-bold">COINGECKO_API_KEY=...</span> to{" "}
                  <span className="font-bold">.env.local</span> (copy from{" "}
                  <span className="font-bold">.env.example</span>) and restart{" "}
                  <span className="font-bold">npm run dev</span>.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Loading State */}
        {loadingReport && (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
            <div>
              <p className="text-sm font-bold text-slate-900">
                Inspecting Solana on-chain data...
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Fetching liquidity pools, creator authorities, top holders, and recent swaps via CoinGecko API.
              </p>
            </div>
          </div>
        )}

        {/* Full Token Report */}
        {!loadingReport && report && (
          <div className="space-y-5">
            <SafetyVerdictCard report={report} />
            <SwapSimulatorCard report={report} />
            <OnchainBreakdown report={report} />
          </div>
        )}

        {/* Empty Onboarding State */}
        {!loadingReport && !report && !errorMsg && searchResults.length === 0 && (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                1. Contract Checks
              </div>
              <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                Catch Mint & Freeze Traps
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Instantly see whether the creator can still print unlimited tokens or freeze your wallet from selling.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                2. Liquidity Simulation
              </div>
              <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                Know Your Real Slippage
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Enter how much USD you plan to swap and verify whether top Solana DEX pools have enough depth.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                3. Whale & Order Flow
              </div>
              <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                Spot Insider Concentration
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Inspect top-10 wallet ownership and live buy vs. sell pressure before you enter a position.
              </p>
            </div>
          </section>
        )}
      </main>

      {/* Required CoinGecko Attribution Footer */}
      <footer className="border-t border-slate-200 bg-white py-5 mt-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">SolCheck</span>
            <span>•</span>
            <span>Pre-Swap Solana Token Safety Guard</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>Market & on-chain data</span>
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-emerald-700 hover:underline"
            >
              Powered by CoinGecko API
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
