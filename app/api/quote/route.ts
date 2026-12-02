import { type NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddressFormat } from "@/lib/client-utils";
import type { JupiterQuoteCheck } from "@/lib/types";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const JUPITER_LITE_QUOTE_URL = "https://lite-api.jup.ag/swap/v1/quote";

export async function GET(request: NextRequest) {
  const outputMint = request.nextUrl.searchParams.get("outputMint")?.trim() ?? "";
  const usdAmountRaw = Number(request.nextUrl.searchParams.get("usdAmount") ?? "0");
  const decimalsRaw = request.nextUrl.searchParams.get("decimals");
  const cgPriceRaw = request.nextUrl.searchParams.get("coingeckoPriceUsd");

  if (!isValidSolanaAddressFormat(outputMint)) {
    return NextResponse.json(
      { error: "Invalid Solana output mint address." },
      { status: 400 }
    );
  }

  if (!Number.isFinite(usdAmountRaw) || usdAmountRaw <= 0) {
    return NextResponse.json(
      { error: "usdAmount must be greater than 0." },
      { status: 400 }
    );
  }

  const usdAmount = Math.min(usdAmountRaw, 1_000_000);
  const coingeckoPriceUsd =
    cgPriceRaw !== null && Number.isFinite(Number(cgPriceRaw)) && Number(cgPriceRaw) > 0
      ? Number(cgPriceRaw)
      : null;
  const decimals =
    decimalsRaw !== null && Number.isFinite(Number(decimalsRaw))
      ? Number(decimalsRaw)
      : null;

  const jupiterSwapUrl = `https://jup.ag/swap/USDC-${encodeURIComponent(outputMint)}`;

  if (outputMint === USDC_MINT) {
    const payload: JupiterQuoteCheck = {
      outputMint,
      usdAmount,
      noRoute: false,
      sameAsset: true,
      tokensOut: usdAmount,
      impliedPriceUsd: 1,
      coingeckoPriceUsd: coingeckoPriceUsd ?? 1,
      priceGapPct: 0,
      jupiterPriceImpactPct: 0,
      routeLabels: ["Direct USDC"],
      guardStatus: "ALIGNED",
      guardHeadline: "1:1 USDC — no swap conversion needed",
      guardDetail: "You are inspecting USDC itself, which is the base quote currency.",
      jupiterSwapUrl: "https://jup.ag/swap/SOL-USDC",
    };
    return NextResponse.json(payload, { status: 200 });
  }

  const usdcAtomic = Math.max(1, Math.round(usdAmount * 1_000_000));
  const quoteUrl = `${JUPITER_LITE_QUOTE_URL}?inputMint=${USDC_MINT}&outputMint=${encodeURIComponent(outputMint)}&amount=${usdcAtomic}&slippageBps=50`;

  try {
    const res = await fetch(quoteUrl, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const noRoutePayload: JupiterQuoteCheck = {
        outputMint,
        usdAmount,
        noRoute: true,
        tokensOut: null,
        impliedPriceUsd: null,
        coingeckoPriceUsd,
        priceGapPct: null,
        jupiterPriceImpactPct: null,
        routeLabels: [],
        guardStatus: "BLOCKED_WARNING",
        guardHeadline: "No live Jupiter swap route available",
        guardDetail:
          res.status === 400 || errText.toLowerCase().includes("route")
            ? "Jupiter could not find a liquid swap route from USDC for this trade size."
            : `Jupiter quote API returned status ${res.status}.`,
        jupiterSwapUrl,
      };
      return NextResponse.json(noRoutePayload, { status: 200 });
    }

    const quote = (await res.json()) as {
      outAmount?: string;
      priceImpactPct?: string | number;
      routePlan?: Array<{
        swapInfo?: { label?: string };
      }>;
    };

    const routeLabels = Array.from(
      new Set(
        (quote.routePlan ?? [])
          .map((step) => step.swapInfo?.label)
          .filter((label): label is string => Boolean(label))
      )
    );

    const rawImpact = Number(quote.priceImpactPct ?? 0);
    // Jupiter priceImpactPct is returned as a decimal ratio (e.g. "0.0012" = 0.12%)
    const jupiterPriceImpactPct = Number.isFinite(rawImpact)
      ? Math.abs(rawImpact) * 100
      : null;

    let tokensOut: number | null = null;
    let impliedPriceUsd: number | null = null;
    let priceGapPct: number | null = null;

    if (quote.outAmount && decimals !== null && decimals >= 0) {
      const parsedOut = Number(quote.outAmount) / 10 ** decimals;
      if (Number.isFinite(parsedOut) && parsedOut > 0) {
        tokensOut = parsedOut;
        impliedPriceUsd = usdAmount / parsedOut;
        if (coingeckoPriceUsd !== null && coingeckoPriceUsd > 0) {
          priceGapPct =
            ((impliedPriceUsd - coingeckoPriceUsd) / coingeckoPriceUsd) * 100;
        }
      }
    }

    const absGap = priceGapPct !== null ? Math.abs(priceGapPct) : 0;
    const impact = jupiterPriceImpactPct ?? 0;

    let guardStatus: JupiterQuoteCheck["guardStatus"] = "ALIGNED";
    let guardHeadline = "Live Jupiter route matches CoinGecko spot price";
    let guardDetail =
      "Execution quote is tightly aligned with CoinGecko's on-chain market price.";

    if (impact >= 3 || absGap >= 5) {
      guardStatus = "BLOCKED_WARNING";
      guardHeadline = "High execution gap vs. CoinGecko spot price";
      guardDetail = `Swapping $${usdAmount.toLocaleString()} incurs ${impact.toFixed(2)}% route impact${
        priceGapPct !== null
          ? ` and ${priceGapPct >= 0 ? "+" : ""}${priceGapPct.toFixed(2)}% price gap vs. CoinGecko`
          : ""
      }. Split into smaller trades or avoid.`;
    } else if (impact >= 1 || absGap >= 1.5) {
      guardStatus = "CAUTION";
      guardHeadline = "Moderate quote spread detected on Jupiter";
      guardDetail = `Live execution has ${impact.toFixed(2)}% price impact${
        priceGapPct !== null
          ? ` (${priceGapPct >= 0 ? "+" : ""}${priceGapPct.toFixed(2)}% vs. CoinGecko spot)`
          : ""
      }. Consider lowering your swap size.`;
    }

    const payload: JupiterQuoteCheck = {
      outputMint,
      usdAmount,
      noRoute: false,
      tokensOut,
      impliedPriceUsd,
      coingeckoPriceUsd,
      priceGapPct,
      jupiterPriceImpactPct,
      routeLabels,
      guardStatus,
      guardHeadline,
      guardDetail,
      jupiterSwapUrl,
    };

    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        outputMint,
        usdAmount,
        noRoute: true,
        tokensOut: null,
        impliedPriceUsd: null,
        coingeckoPriceUsd,
        priceGapPct: null,
        jupiterPriceImpactPct: null,
        routeLabels: [],
        guardStatus: "CAUTION",
        guardHeadline: "Live Jupiter quote temporarily unreachable",
        guardDetail:
          "Could not reach Jupiter quote API right now; rely on the CoinGecko pool liquidity estimate above.",
        jupiterSwapUrl,
      } satisfies JupiterQuoteCheck,
      { status: 200 }
    );
  }
}
