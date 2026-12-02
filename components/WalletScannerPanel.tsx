"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Shield, Wallet, X } from "@/components/Icons";
import { formatUsdCompact } from "@/lib/client-utils";
import type { WalletScanResult } from "@/lib/types";
import { TokenAvatar } from "./TokenAvatar";

interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  connect: () => Promise<{ publicKey: { toString: () => string } }>;
}

declare global {
  interface Window {
    phantom?: { solana?: SolanaProvider };
    solana?: SolanaProvider;
    solflare?: SolanaProvider;
    backpack?: SolanaProvider;
  }
}

interface WalletScannerPanelProps {
  onSelectToken?: (mintAddress: string) => void;
  onClose?: () => void;
}

function getSolanaProvider(): SolanaProvider | null {
  if (typeof window === "undefined") return null;

  // Prefer Phantom's dedicated namespace so MetaMask/EVM extensions don't intercept
  if (window.phantom?.solana?.isPhantom) {
    return window.phantom.solana;
  }
  if (window.solflare?.isSolflare) {
    return window.solflare;
  }
  if (window.backpack?.isBackpack) {
    return window.backpack;
  }
  if (
    window.solana &&
    (window.solana.isPhantom ||
      window.solana.isSolflare ||
      window.solana.isBackpack)
  ) {
    return window.solana;
  }
  return null;
}

export function WalletScannerPanel({
  onSelectToken,
  onClose,
}: WalletScannerPanelProps) {
  const [walletInput, setWalletInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<WalletScanResult | null>(null);

  const runScan = async (address: string) => {
    const clean = address.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to scan wallet.");
        setScanResult(null);
      } else {
        setScanResult(data as WalletScanResult);
      }
    } catch {
      setError("Network error scanning Solana wallet.");
    } finally {
      setLoading(false);
    }
  };

  const connectBrowserWallet = async () => {
    setError(null);
    const provider = getSolanaProvider();
    if (!provider) {
      setError(
        "No Solana wallet extension found (Phantom, Solflare, or Backpack). Note: MetaMask is an EVM wallet. Paste any Solana wallet address in the box to scan without connecting."
      );
      return;
    }

    try {
      const resp = await provider.connect();
      const pubkey = resp?.publicKey?.toString();
      if (!pubkey) {
        setError("Wallet connected, but no Solana public key was returned.");
        return;
      }
      setWalletInput(pubkey);
      await runScan(pubkey);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Wallet connection was cancelled or rejected.";
      setError(message);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Scan Your Solana Wallet Holdings
            </h3>
            <p className="text-xs text-slate-500">
              Connect Phantom/Solflare/Backpack or paste any Solana address to audit tokens you hold.
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close wallet scanner"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={() => void connectBrowserWallet()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 shrink-0 cursor-pointer"
        >
          <Wallet className="h-3.5 w-3.5" />
          Connect Solana Wallet
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runScan(walletInput);
          }}
          className="flex flex-1 gap-2"
        >
          <input
            type="text"
            value={walletInput}
            onChange={(e) => setWalletInput(e.target.value)}
            placeholder="Or paste any Solana wallet address..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !walletInput.trim()}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Scan"}
          </button>
        </form>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          {error}
        </div>
      )}

      {scanResult && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-2.5 text-xs">
            <div>
              <span className="text-slate-500">SOL Balance: </span>
              <span className="font-mono font-bold text-slate-900">
                {scanResult.solBalance.toFixed(4)} SOL
              </span>
              {scanResult.solValueUsd !== null && (
                <span className="text-slate-500 ml-1">
                  ({formatUsdCompact(scanResult.solValueUsd)})
                </span>
              )}
            </div>
            <div>
              <span className="text-slate-500">Indexed Portfolio Value: </span>
              <span className="font-mono font-bold text-emerald-700">
                {formatUsdCompact(scanResult.totalUsdValue)}
              </span>
            </div>
          </div>

          {scanResult.holdings.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              No non-zero SPL token balances found in this wallet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
              {scanResult.holdings.map((h) => (
                <div
                  key={h.mint}
                  className="flex items-center justify-between gap-3 bg-white px-3.5 py-2.5 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TokenAvatar
                      src={h.imageUrl}
                      symbol={h.symbol || "SPL"}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {h.name || "Unindexed Token"}{" "}
                        <span className="font-mono text-slate-500 font-normal">
                          {h.symbol || ""}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {h.amount.toLocaleString(undefined, {
                          maximumFractionDigits: 4,
                        })}{" "}
                        • {h.mint.slice(0, 5)}...{h.mint.slice(-4)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right hidden sm:block">
                      <div className="text-xs font-mono font-semibold text-slate-800">
                        {formatUsdCompact(h.valueUsd)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Liq: {formatUsdCompact(h.reserveUsd)}
                      </div>
                    </div>
                    {onSelectToken ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectToken(h.mint);
                          onClose?.();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <Shield className="h-3 w-3" />
                        Check Safety
                      </button>
                    ) : (
                      <Link
                        href={`/token/${encodeURIComponent(h.mint)}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        <Shield className="h-3 w-3" />
                        Check Safety
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
