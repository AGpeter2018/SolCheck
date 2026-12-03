import { type NextRequest, NextResponse } from "next/server";
import { formatUsdCompact } from "@/lib/client-utils";
import type { TokenCheckReport } from "@/lib/types";

function buildGroundedBullets(report: TokenCheckReport): string[] {
  const bullets: string[] = [];

  if (report.copycatWarning) {
    bullets.push(
      `Watch out: "${report.symbol}" matches ${report.copycatWarning.canonicalName}, which has a verified higher-liquidity mint. Double-check the address before buying.`
    );
  } else if (report.mintAuthorityActive === false && report.freezeAuthorityActive === false) {
    bullets.push(
      `Contract safety looks clean: the creator cannot mint extra ${report.symbol} tokens or freeze your wallet.`
    );
  } else if (report.mintAuthorityActive || report.freezeAuthorityActive) {
    bullets.push(
      `Contract warning: creator authority flags remain enabled (${report.mintAuthorityActive ? "mint active" : ""}${report.mintAuthorityActive && report.freezeAuthorityActive ? ", " : ""}${report.freezeAuthorityActive ? "freeze active" : ""}), which carries high dilution or lock-up risk.`
    );
  } else {
    bullets.push(
      `Authority flags were not returned for ${report.symbol}; verify the mint on Solscan before trading large amounts.`
    );
  }

  const topPool = report.pools[0];
  if (report.totalReserveUsd >= 250_000) {
    bullets.push(
      `Liquidity is deep at ${formatUsdCompact(report.totalReserveUsd)}${topPool ? ` (led by ${topPool.dex})` : ""}, so typical consumer swaps ($50–$1,000) should fill with low slippage.`
    );
  } else if (report.totalReserveUsd >= 25_000) {
    bullets.push(
      `Liquidity is moderate (${formatUsdCompact(report.totalReserveUsd)}). Stick to smaller test swaps and check the live Jupiter quote before confirming.`
    );
  } else {
    bullets.push(
      `Liquidity is very thin (${formatUsdCompact(report.totalReserveUsd)}). Even small trades can trigger heavy price impact or leave you unable to exit cleanly.`
    );
  }

  if (report.holders.top10Pct !== null) {
    bullets.push(
      report.holders.top10Pct >= 50
        ? `Whale concentration is high: the top 10 wallets control ${report.holders.top10Pct.toFixed(1)}% of supply, increasing sudden dump risk.`
        : `Supply is reasonably spread out, with the top 10 wallets holding ${report.holders.top10Pct.toFixed(1)}%.`
    );
  } else if (report.tradeFlow.sampleCount >= 5) {
    bullets.push(
      `Recent on-chain trading shows ${report.tradeFlow.buyPressurePct.toFixed(0)}% buy volume across the latest ${report.tradeFlow.sampleCount} swaps.`
    );
  }

  return bullets;
}

export async function POST(request: NextRequest) {
  let report: TokenCheckReport;
  try {
    report = (await request.json()) as TokenCheckReport;
    if (!report || !report.address || !report.symbol) {
      return NextResponse.json(
        { error: "Invalid token report payload." },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (!openAiKey) {
    return NextResponse.json(
      {
        source: "grounded-rules",
        bullets: buildGroundedBullets(report),
      },
      { status: 200 }
    );
  }

  try {
    const facts = {
      name: report.name,
      symbol: report.symbol,
      verdict: report.verdict,
      safetyScore: report.safetyScore,
      priceUsd: report.priceUsd,
      totalReserveUsd: report.totalReserveUsd,
      volume24hUsd: report.volume24hUsd,
      mintAuthorityActive: report.mintAuthorityActive,
      freezeAuthorityActive: report.freezeAuthorityActive,
      top10HoldersPct: report.holders.top10Pct,
      buyPressurePct: report.tradeFlow.buyPressurePct,
      copycatWarning: report.copycatWarning?.reason ?? null,
    };

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You explain Solana token safety reports to crypto beginners in plain English. Return strict JSON: { \"bullets\": [string, string, string] }. Only reference numbers and facts explicitly present in the provided JSON. Never invent prices or promises of profit.",
          },
          {
            role: "user",
            content: JSON.stringify(facts),
          },
        ],
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data.choices?.[0]?.message?.content;
      if (rawContent) {
        const parsed = JSON.parse(rawContent) as { bullets?: unknown };
        if (
          Array.isArray(parsed.bullets) &&
          parsed.bullets.every((b) => typeof b === "string")
        ) {
          return NextResponse.json(
            { source: "openai", bullets: parsed.bullets.slice(0, 4) },
            { status: 200 }
          );
        }
      }
    }
  } catch {
    // Fall back cleanly to deterministic grounded summary
  }

  return NextResponse.json(
    {
      source: "grounded-rules",
      bullets: buildGroundedBullets(report),
    },
    { status: 200 }
  );
}
