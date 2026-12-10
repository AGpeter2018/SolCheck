"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Wallet,
} from "@/components/Icons";
import { formatUsdCompact } from "@/lib/client-utils";
import {
  DEFAULT_RISK_PROFILE,
  evaluatePreSwapDecision,
} from "@/lib/risk-engine";
import type {
  PersonalRiskProfile,
  TokenCheckReport,
  WalletScanResult,
} from "@/lib/types";

const PROFILE_STORAGE_KEY = "solcheck_risk_profile";
const WALLET_STORAGE_KEY = "solcheck_wallet_address";

const PROFILE_PRESETS: Record<string, PersonalRiskProfile> = {
  Conservative: {
    maxSwapUsd: 250,
    maxTokenExposurePct: 15,
    minSafetyScore: 75,
    maxSlippagePct: 1.0,
  },
  Balanced: DEFAULT_RISK_PROFILE,
  Aggressive: {
    maxSwapUsd: 2000,
    maxTokenExposurePct: 50,
    minSafetyScore: 45,
    maxSlippagePct: 5.0,
  },
};

interface PreSwapGuardPanelProps {
  report: TokenCheckReport;
  swapUsd: number;
  estimatedSlippagePct: number;
  txSimulationStatus?: "passed" | "failed" | "rpc_unavailable" | null;
}

export function PreSwapGuardPanel({
  report,
  swapUsd,
  estimatedSlippagePct,
  txSimulationStatus,
}: PreSwapGuardPanelProps) {
  const [profile, setProfile] = useState<PersonalRiskProfile>(DEFAULT_RISK_PROFILE);
  const [showProfileEditor, setShowProfileEditor] = useState(false);

  const [walletInput, setWalletInput] = useState("");
  const [walletScan, setWalletScan] = useState<WalletScanResult | null>(null);
  const [loadingWallet, setLoadingWallet] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const scanWallet = async (address: string) => {
    const clean = address.trim();
    if (!clean) return;
    setLoadingWallet(true);
    setWalletError(null);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setWalletError(data.error || "Could not scan wallet.");
        setWalletScan(null);
      } else {
        setWalletScan(data as WalletScanResult);
        localStorage.setItem(WALLET_STORAGE_KEY, clean);
      }
    } catch {
      setWalletError("Network error scanning wallet.");
    } finally {
      setLoadingWallet(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const savedProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile) as Partial<PersonalRiskProfile>;
          setProfile({
            maxSwapUsd:
              Number(parsed.maxSwapUsd) || DEFAULT_RISK_PROFILE.maxSwapUsd,
            maxTokenExposurePct:
              Number(parsed.maxTokenExposurePct) ||
              DEFAULT_RISK_PROFILE.maxTokenExposurePct,
            minSafetyScore:
              Number(parsed.minSafetyScore) ||
              DEFAULT_RISK_PROFILE.minSafetyScore,
            maxSlippagePct:
              Number(parsed.maxSlippagePct) ||
              DEFAULT_RISK_PROFILE.maxSlippagePct,
          });
        }
        const savedWallet = localStorage.getItem(WALLET_STORAGE_KEY);
        if (savedWallet) {
          setWalletInput(savedWallet);
          void scanWallet(savedWallet);
        }
      } catch {
        // Ignore localStorage access errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateProfile = (next: PersonalRiskProfile) => {
    setProfile(next);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const decision = evaluatePreSwapDecision({
    tokenAddress: report.address,
    tokenSymbol: report.symbol,
    safetyScore: report.safetyScore,
    verdict: report.verdict,
    hasCopycatWarning: Boolean(report.copycatWarning),
    swapUsd,
    estimatedSlippagePct,
    profile,
    walletScan,
    txSimulationStatus,
  });

  const decisionStyle = {
    PROCEED: {
      box: "border-emerald-300 bg-emerald-50/70 text-emerald-950",
      badge: "bg-emerald-600 text-white",
      Icon: CheckCircle2,
      iconColor: "text-emerald-600",
    },
    REVIEW: {
      box: "border-amber-300 bg-amber-50/80 text-amber-950",
      badge: "bg-amber-500 text-white",
      Icon: AlertTriangle,
      iconColor: "text-amber-600",
    },
    STOP: {
      box: "border-rose-300 bg-rose-50/80 text-rose-950",
      badge: "bg-rose-600 text-white",
      Icon: ShieldAlert,
      iconColor: "text-rose-600",
    },
  }[decision.status];

  const DecisionIcon = decisionStyle.Icon;

  return (
    <div className="space-y-3 pt-2 border-t border-slate-100">
      {/* Personal Risk Profile + Portfolio Exposure Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-800">
              Personal Risk Profile:
            </span>
            <span className="text-[11px] text-slate-600 font-mono">
              Max ${profile.maxSwapUsd} • Max {profile.maxTokenExposurePct}% exposure • Score {profile.minSafetyScore}+ • Slippage ≤ {profile.maxSlippagePct}%
            </span>
            <button
              type="button"
              onClick={() => setShowProfileEditor((v) => !v)}
              className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              {showProfileEditor ? "Done" : "Edit Limits"}
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void scanWallet(walletInput);
          }}
          className="flex w-full lg:w-auto items-center gap-2"
        >
          <Wallet className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={walletInput}
            onChange={(e) => setWalletInput(e.target.value)}
            placeholder="Solana wallet for exposure check..."
            className="min-w-0 flex-1 lg:w-56 lg:flex-none rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-mono text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loadingWallet || !walletInput.trim()}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {loadingWallet ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              "Check Exposure"
            )}
          </button>
        </form>
      </div>

      {walletError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {walletError}
        </div>
      )}

      {/* Editable Personal Risk Profile Drawer */}
      {showProfileEditor && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              Set Your Trading & Exposure Limits
            </span>
            <div className="flex gap-1.5">
              {Object.entries(PROFILE_PRESETS).map(([label, preset]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => updateProfile(preset)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 block">
                Max Swap (USD)
              </span>
              <input
                type="number"
                min={10}
                value={profile.maxSwapUsd}
                onChange={(e) =>
                  updateProfile({
                    ...profile,
                    maxSwapUsd: Math.max(10, Number(e.target.value) || 10),
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono font-semibold text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 block">
                Max Token Exposure (%)
              </span>
              <input
                type="number"
                min={1}
                max={100}
                value={profile.maxTokenExposurePct}
                onChange={(e) =>
                  updateProfile({
                    ...profile,
                    maxTokenExposurePct: Math.min(
                      100,
                      Math.max(1, Number(e.target.value) || 1)
                    ),
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono font-semibold text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 block">
                Min Safety Score
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={profile.minSafetyScore}
                onChange={(e) =>
                  updateProfile({
                    ...profile,
                    minSafetyScore: Math.min(
                      100,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono font-semibold text-slate-900"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] text-slate-500 block">
                Max Slippage (%)
              </span>
              <input
                type="number"
                min={0.1}
                step={0.5}
                value={profile.maxSlippagePct}
                onChange={(e) =>
                  updateProfile({
                    ...profile,
                    maxSlippagePct: Math.max(0.1, Number(e.target.value) || 0.5),
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono font-semibold text-slate-900"
              />
            </label>
          </div>
        </div>
      )}

      {/* Portfolio Exposure Bar (when wallet is scanned) */}
      {decision.projectedExposurePct !== null &&
        decision.portfolioTotalUsd !== null && (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">
                Portfolio Exposure Impact ({report.symbol})
              </span>
              <span className="font-mono text-slate-600">
                Current:{" "}
                <strong>{decision.currentExposurePct?.toFixed(1)}%</strong> →
                After {formatUsdCompact(swapUsd)} swap:{" "}
                <strong
                  className={
                    decision.projectedExposurePct > profile.maxTokenExposurePct
                      ? "text-rose-600"
                      : "text-emerald-700"
                  }
                >
                  {decision.projectedExposurePct.toFixed(1)}%
                </strong>{" "}
                <span className="text-slate-400">
                  (Limit: {profile.maxTokenExposurePct}% of{" "}
                  {formatUsdCompact(decision.portfolioTotalUsd)})
                </span>
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  decision.projectedExposurePct > profile.maxTokenExposurePct
                    ? "bg-rose-500"
                    : "bg-emerald-500"
                }`}
                style={{
                  width: `${Math.min(100, decision.projectedExposurePct)}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
              {decision.highRiskExposurePct !== null && (
                <span>
                  High-Risk / Thin-Liq Exposure:{" "}
                  <strong
                    className={
                      decision.highRiskExposurePct > 40
                        ? "text-rose-600"
                        : "text-slate-700"
                    }
                  >
                    {decision.highRiskExposurePct.toFixed(1)}%
                  </strong>
                </span>
              )}
              {decision.diversificationLabel && decision.topHoldingSymbol && (
                <span>
                  Concentration:{" "}
                  <strong className="text-slate-700">
                    {decision.diversificationLabel}
                  </strong>{" "}
                  (Top: {decision.topHoldingSymbol}{" "}
                  {decision.topHoldingPct?.toFixed(1)}%)
                </span>
              )}
            </div>
          </div>
        )}

      {/* Pre-Swap Risk Decision Banner */}
      <div className={`rounded-xl border p-4 ${decisionStyle.box}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <DecisionIcon
              className={`h-5 w-5 mt-0.5 shrink-0 ${decisionStyle.iconColor}`}
            />
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${decisionStyle.badge}`}
                >
                  {decision.status}
                </span>
                <span className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Pre-Swap Risk Decision
                </span>
              </div>
              <p className="text-sm font-bold mt-1">{decision.headline}</p>
              <ul className="mt-1.5 space-y-1 text-xs opacity-90 list-disc pl-4">
                {decision.reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
