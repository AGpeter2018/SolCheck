"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  Info,
  Link2,
  Loader2,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  BrainCircuit
} from "@/components/Icons";
import { formatUsdCompact } from "@/lib/risk-engine";
import type { RiskSignal, TokenCheckReport } from "@/lib/types";
import { BlinkPreviewModal } from "./BlinkPreviewModal";
import { PriceTrendChart } from "./PriceTrendChart";
import { TokenAvatar } from "./TokenAvatar";

interface SafetyVerdictCardProps {
  report: TokenCheckReport;
}

function getVerdictStyle(verdict: TokenCheckReport["verdict"]) {
  if (verdict === "SAFE") {
    return {
      badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
      ring: "#10b981",
      bgGlow: "border-emerald-200 bg-gradient-to-br from-white via-white to-emerald-50/40",
      label: "LOOKS SAFE",
      Icon: ShieldCheck,
    };
  }
  if (verdict === "CAUTION") {
    return {
      badge: "bg-amber-100 text-amber-800 border-amber-200",
      ring: "#f59e0b",
      bgGlow: "border-amber-200 bg-gradient-to-br from-white via-white to-amber-50/40",
      label: "USE CAUTION",
      Icon: ShieldQuestion,
    };
  }
  return {
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    ring: "#ef4444",
    bgGlow: "border-rose-200 bg-gradient-to-br from-white via-white to-rose-50/40",
    label: "HIGH RISK",
    Icon: ShieldAlert,
  };
}

function SignalBadge({ signal }: { signal: RiskSignal }) {
  const styles = {
    pass: "border-emerald-200/80 bg-emerald-50/70 text-emerald-950",
    warn: "border-amber-200/80 bg-amber-50/70 text-amber-950",
    danger: "border-rose-200/80 bg-rose-50/70 text-rose-950",
    info: "border-slate-200 bg-slate-50 text-slate-800",
  }[signal.severity];

  const Icon = {
    pass: CheckCircle2,
    warn: AlertTriangle,
    danger: ShieldAlert,
    info: Info,
  }[signal.severity];

  const iconColor = {
    pass: "text-emerald-600",
    warn: "text-amber-600",
    danger: "text-rose-600",
    info: "text-slate-500",
  }[signal.severity];

  return (
    <div className={`rounded-xl border p-3.5 ${styles}`}>
      <div className="flex items-start gap-2.5">
        <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconColor}`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
              {signal.label}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${
                signal.impactScore > 0
                  ? "bg-emerald-100 text-emerald-800"
                  : signal.impactScore < 0
                    ? "bg-rose-100 text-rose-800"
                    : "bg-slate-200/80 text-slate-600"
              }`}
            >
              {signal.impactScore > 0
                ? `+${signal.impactScore} pts`
                : signal.impactScore < 0
                  ? `${signal.impactScore} pts`
                  : "0 pts"}
            </span>
          </div>
          <p className="text-sm font-semibold mt-0.5 leading-snug">
            {signal.headline}
          </p>
          <p className="text-xs opacity-80 mt-1 leading-relaxed">
            {signal.detail}
          </p>
        </div>
      </div>
    </div>
  );
}

export function SafetyVerdictCard({ report }: SafetyVerdictCardProps) {
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);
  const [showBlinkModal, setShowBlinkModal] = useState(false);
  const [briefing, setBriefing] = useState<{
    source: string;
    bullets: string[];
  } | null>(null);
  const [loadingBriefing, setLoadingBriefing] = useState(false);

  const loadBriefing = async () => {
    if (briefing) {
      setBriefing(null);
      return;
    }
    setLoadingBriefing(true);
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(report),
      });
      if (res.ok) {
        setBriefing(
          (await res.json()) as { source: string; bullets: string[] }
        );
      }
    } finally {
      setLoadingBriefing(false);
    }
  };

  const style = getVerdictStyle(report.verdict);
  const VerdictIcon = style.Icon;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference - (report.safetyScore / 100) * circumference;

  const copyAddress = async () => {
    await navigator.clipboard.writeText(report.address);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const copyBlinkUrl = async () => {
    const origin = window.location.origin;
    const blinkUrl = `${origin}/api/actions/check?token=${encodeURIComponent(report.address)}`;
    await navigator.clipboard.writeText(blinkUrl);
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 1800);
  };

  const shareOnX = () => {
    const tokenUrl = `${window.location.origin}/token/${encodeURIComponent(report.address)}`;
    const text = [
      `Checked $${report.symbol} on SolCheck before swapping:`,
      `• Safety Score: ${report.safetyScore}/100 (${style.label})`,
      `• Liquidity: ${formatUsdCompact(report.totalReserveUsd)}`,
      ``,
      `Data powered by @coingecko_api`,
    ].join("\n");
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(tokenUrl)}`;
    window.open(intentUrl, "_blank", "noopener,noreferrer");
  };

  const changePct = report.priceChange24hPct;
  const changePositive = changePct !== null && changePct >= 0;

  return (
    <section
      className={`rounded-2xl border p-5 sm:p-6 shadow-sm transition-colors ${style.bgGlow}`}
    >
      {/* Top Row: Token Identity + Score Gauge */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4 min-w-0">
          <TokenAvatar src={report.imageUrl} symbol={report.symbol} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
                {report.name}
              </h2>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 font-mono">
                {report.symbol}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${style.badge}`}
              >
                <VerdictIcon className="h-3.5 w-3.5" />
                {style.label}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={copyAddress}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/80 border border-slate-200 px-2 py-1 font-mono text-slate-600 hover:bg-slate-50 cursor-pointer"
                title="Copy token mint address"
              >
                <span>
                  {report.address.slice(0, 6)}...{report.address.slice(-6)}
                </span>
                {copiedAddr ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>

              <a
                href={`https://solscan.io/token/${report.address}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-slate-800 underline decoration-slate-300 underline-offset-2"
              >
                Solscan
                <ExternalLink className="h-3 w-3" />
              </a>

              <button
                type="button"
                onClick={copyBlinkUrl}
                className="inline-flex items-center gap-1 rounded-md bg-white/80 border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                title="Copy Solana Action / Blink URL"
              >
                <Link2 className="h-3 w-3" />
                <span>{copiedBlink ? "Blink URL Copied!" : "Copy Blink URL"}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowBlinkModal(true)}
                className="inline-flex items-center gap-1 rounded-md bg-white/80 border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <Eye className="h-3 w-3" />
                <span>Preview Blink</span>
              </button>

              <button
                type="button"
                onClick={shareOnX}
                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-white hover:bg-slate-800 cursor-pointer"
              >
                <Share2 className="h-3 w-3" />
                <span>Share on X</span>
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-700 leading-relaxed max-w-2xl">
              {report.verdictSummary}
            </p>
          </div>
        </div>

        {/* Circular Score Ring */}
        <div className="flex items-center gap-4 self-start md:self-center shrink-0 rounded-2xl bg-white border border-slate-200/90 px-4 py-3 shadow-xs">
          <div className="relative h-20 w-20 flex items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 96 96">
              <circle
                cx="48"
                cy="48"
                r={radius}
                stroke="#e2e8f0"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                stroke={style.ring}
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-extrabold text-slate-900 leading-none">
                {report.safetyScore}
              </span>
              <span className="text-[10px] font-medium text-slate-400 mt-0.5">
                / 100
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Safety Score
            </div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">
              {report.verdict === "SAFE"
                ? "Low Risk Profile"
                : report.verdict === "CAUTION"
                  ? "Moderate Risk"
                  : "High Risk Signals"}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                className={`rounded-full px-2 py-0.5 font-semibold ${
                  report.confidenceScore >= 75
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                Confidence: {report.confidenceScore}%
              </span>
              {report.isToken2022 !== null && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                  {report.isToken2022 ? "Token-2022" : "SPL Token"}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {report.gtScore !== null && (
                <>
                  GT: <span className="font-semibold">{report.gtScore.toFixed(0)}/100</span>
                  {" • "}
                </>
              )}
              <span>
                Checked{" "}
                {new Date(report.checkedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Copycat / Impersonation Warning Banner */}
      {report.copycatWarning && (
        <div className="mt-5 rounded-xl border border-rose-300 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
                Possible Fake / Copycat Token Detected
              </div>
              <p className="text-xs sm:text-sm text-rose-900 mt-0.5 leading-relaxed">
                {report.copycatWarning.reason}
              </p>
            </div>
          </div>
          <Link
            href={`/token/${encodeURIComponent(report.copycatWarning.canonicalAddress)}`}
            className="inline-flex items-center justify-center rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 shrink-0 transition-colors"
          >
            Inspect Canonical {report.copycatWarning.canonicalSymbol}
            {report.copycatWarning.canonicalReserveUsd !== null
              ? ` (${formatUsdCompact(report.copycatWarning.canonicalReserveUsd)} liq)`
              : ""}{" "}
            →
          </Link>
        </div>
      )}

      {/* 3-Second Beginner Answer Strip */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Can creator print more?
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              report.mintAuthorityActive === false
                ? "bg-emerald-100 text-emerald-800"
                : report.mintAuthorityActive === true
                  ? "bg-rose-100 text-rose-800"
                  : "bg-slate-100 text-slate-600"
            }`}
          >
            {report.mintAuthorityActive === false
              ? "No (Safe)"
              : report.mintAuthorityActive === true
                ? "Yes (Risk)"
                : "Unknown"}
          </span>
        </div>

        <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Can creator freeze wallet?
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              report.freezeAuthorityActive === false
                ? "bg-emerald-100 text-emerald-800"
                : report.freezeAuthorityActive === true
                  ? "bg-rose-100 text-rose-800"
                  : "bg-slate-100 text-slate-600"
            }`}
          >
            {report.freezeAuthorityActive === false
              ? "No (Safe)"
              : report.freezeAuthorityActive === true
                ? "Yes (Risk)"
                : "Unknown"}
          </span>
        </div>

        <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Canonical mint?
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              report.canonicalStatus === "impersonator_risk" || report.copycatWarning
                ? "bg-rose-100 text-rose-800"
                : report.canonicalStatus === "verified"
                  ? "bg-emerald-100 text-emerald-800"
                  : report.canonicalStatus === "unverified"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-600"
            }`}
          >
            {report.canonicalStatus === "impersonator_risk" || report.copycatWarning
              ? "Possible Clone"
              : report.canonicalStatus === "verified"
                ? "Verified Mint"
                : report.canonicalStatus === "unverified"
                  ? "Unverified"
                  : "Unavailable"}
          </span>
        </div>
      </div>

      {/* Key Metrics Strip */}
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">Token Price</div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-base font-bold text-slate-900 font-mono">
              {formatUsdCompact(report.priceUsd)}
            </span>
            {changePct !== null && (
              <span
                className={`text-xs font-semibold ${
                  changePositive ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {changePositive ? "+" : ""}
                {changePct.toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">
            Pool Liquidity
          </div>
          <div className="mt-0.5 text-base font-bold text-slate-900 font-mono">
            {formatUsdCompact(report.totalReserveUsd)}
          </div>
        </div>

        <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">
            24h Trading Vol
          </div>
          <div className="mt-0.5 text-base font-bold text-slate-900 font-mono">
            {formatUsdCompact(report.volume24hUsd)}
          </div>
        </div>

        <div className="rounded-xl bg-white/90 border border-slate-200/80 px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">
            Market Size (MCap)
          </div>
          <div className="mt-0.5 text-base font-bold text-slate-900 font-mono">
            {formatUsdCompact(report.marketCapUsd ?? report.fdvUsd)}
          </div>
        </div>
      </div>

      {/* Plain-English Beginner Briefing */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => void loadBriefing()}
          disabled={loadingBriefing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer shadow-2xs"
        >
          {loadingBriefing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
          ) : (
            <BrainCircuit className="h-3.5 w-3.5 text-emerald-600" />
          )}
          <span>
            {briefing
              ? "Hide Plain-English Briefing"
              : "Explain This Token for Beginners"}
          </span>
        </button>

        {briefing && (
          <div className="mt-2.5 rounded-xl border border-emerald-200/80 bg-white p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <span>Beginner Action Briefing</span>
              <span className="font-normal text-slate-400">
                {briefing.source === "openai"
                  ? "AI-assisted • Grounded in CoinGecko"
                  : "Grounded in CoinGecko Metrics"}
              </span>
            </div>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 list-disc pl-4">
              {briefing.bullets.map((line, i) => (
                <li key={i} className="leading-relaxed">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* 7-Day Pool OHLCV Price Trend Sparkline */}
      {report.priceTrend && (
        <PriceTrendChart trend={report.priceTrend} symbol={report.symbol} />
      )}

      {/* Plain-English Signals Grid */}
      <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Evidence-Backed Safety Breakdown
          </h3>
          <span className="text-[11px] text-slate-400">
            Base score 75 + individual signal adjustments • Source:{" "}
            {report.onChainSource === "solana-rpc"
              ? "Solana RPC + CoinGecko"
              : "CoinGecko API"}
          </span>
        </div>

        {report.missingChecks.length > 0 && (
          <div className="mb-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            <span className="font-bold">Missing checks ({report.missingChecks.length}): </span>
            <span>{report.missingChecks.join(", ")}. Unavailable checks are never counted as passing.</span>
          </div>
        )}

        {report.isToken2022 && (
          <div className="mb-3 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-950">
            <span className="font-bold">Token-2022 Program Detected: </span>
            {report.token2022Extensions.length > 0 ? (
              <span>
                Extensions found:{" "}
                {report.token2022Extensions
                  .map((e) => `${e.label} (${e.implication})`)
                  .join(" • ")}
              </span>
            ) : (
              <span>No high-risk Token-2022 extensions active on this mint.</span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {report.signals.map((signal) => (
            <SignalBadge key={signal.id} signal={signal} />
          ))}
        </div>
      </div>

      {showBlinkModal && (
        <BlinkPreviewModal
          tokenAddress={report.address}
          tokenSymbol={report.symbol}
          onClose={() => setShowBlinkModal(false)}
        />
      )}
    </section>
  );
}
