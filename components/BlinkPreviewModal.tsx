"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Loader2, BrainCircuit, X } from "@/components/Icons";
import { TokenAvatar } from "./TokenAvatar";

interface ActionButton {
  type?: string;
  label: string;
  href: string;
}

interface ActionPayload {
  type?: string;
  icon?: string;
  title?: string;
  description?: string;
  label?: string;
  links?: {
    actions?: ActionButton[];
  };
}

interface BlinkPreviewModalProps {
  tokenAddress: string;
  tokenSymbol: string;
  onClose: () => void;
}

export function BlinkPreviewModal({
  tokenAddress,
  tokenSymbol,
  onClose,
}: BlinkPreviewModalProps) {
  const [payload, setPayload] = useState<ActionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);
  const [copiedDial, setCopiedDial] = useState(false);
  const [testInput, setTestInput] = useState("");
  const [postResult, setPostResult] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const actionUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/actions/check?token=${encodeURIComponent(tokenAddress)}`
      : `/api/actions/check?token=${encodeURIComponent(tokenAddress)}`;

  const dialToUrl = `https://dial.to/?action=${encodeURIComponent(`solana-action:${actionUrl}`)}`;

  useEffect(() => {
    let cancelled = false;
    const loadAction = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/actions/check?token=${encodeURIComponent(tokenAddress)}`
        );
        if (res.ok && !cancelled) {
          setPayload((await res.json()) as ActionPayload);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadAction();
    return () => {
      cancelled = true;
    };
  }, [tokenAddress]);

  const copyDialLink = async () => {
    await navigator.clipboard.writeText(dialToUrl);
    setCopiedDial(true);
    setTimeout(() => setCopiedDial(false), 1800);
  };

  const runBlinkPostTest = async () => {
    const target = testInput.trim() || tokenAddress;
    setPosting(true);
    setPostResult(null);
    try {
      const res = await fetch(
        `/api/actions/check?token=${encodeURIComponent(target)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ account: "11111111111111111111111111111111" }),
        }
      );
      const data = (await res.json()) as { title?: string; description?: string; message?: string };
      setPostResult(
        data.title
          ? `${data.title} — ${data.description ?? ""}`
          : data.message ?? "Action executed."
      );
    } catch {
      setPostResult("Failed to execute Solana Action POST.");
    } finally {
      setPosting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Solana Blink Preview"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Live Solana Blink Preview ({tokenSymbol})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close Blink preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>Fetching live Solana Action metadata...</span>
            </div>
          ) : payload ? (
            <>
              {/* Simulated Blink Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <TokenAvatar
                    src={payload.icon}
                    symbol={tokenSymbol}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Solana Action • v2.1.3
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                      {payload.title}
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {payload.description}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/token/${encodeURIComponent(tokenAddress)}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <span>Open Full SolCheck Report</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={testInput}
                      onChange={(e) => setTestInput(e.target.value)}
                      placeholder="Test POST with another mint address..."
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void runBlinkPostTest()}
                      disabled={posting}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {posting ? "Running..." : "Test Action"}
                    </button>
                  </div>

                  {postResult && (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900">
                      {postResult}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={copyDialLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  {copiedDial ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedDial ? "dial.to Blink Copied!" : "Copy dial.to Blink Link"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowRaw((v) => !v)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                >
                  {showRaw ? "Hide Action JSON" : "View Action JSON"}
                </button>
              </div>

              {showRaw && (
                <pre className="max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] font-mono text-emerald-300">
                  {JSON.stringify(payload, null, 2)}
                </pre>
              )}
            </>
          ) : (
            <p className="text-xs text-rose-600 text-center py-6">
              Unable to load Solana Action metadata.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
