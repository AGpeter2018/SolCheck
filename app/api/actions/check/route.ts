import { type NextRequest, NextResponse } from "next/server";
import { fetchSolanaTokenReport, isValidSolanaAddress } from "@/lib/coingecko";
import { formatUsdCompact } from "@/lib/risk-engine";

const DEFAULT_SOL_MINT = "So11111111111111111111111111111111111111112";

const BLINK_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: BLINK_HEADERS });
}

export async function GET(request: NextRequest) {
  const tokenParam =
    request.nextUrl.searchParams.get("token")?.trim() || DEFAULT_SOL_MINT;
  const appBase =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;

  if (!isValidSolanaAddress(tokenParam)) {
    return NextResponse.json(
      {
        type: "action",
        icon: `${appBase}/favicon.ico`,
        title: "SolCheck — Pre-Swap Token Safety Guard",
        description:
          "Enter any Solana token mint address to inspect liquidity, creator authorities, and holder risk powered by CoinGecko API.",
        label: "Check Token",
        links: {
          actions: [
            {
              type: "post",
              label: "Run Safety Check",
              href: `${appBase}/api/actions/check?token={token}`,
              parameters: [
                {
                  name: "token",
                  label: "Solana Token Mint Address",
                  required: true,
                },
              ],
            },
          ],
        },
      },
      { headers: BLINK_HEADERS }
    );
  }

  try {
    const report = await fetchSolanaTokenReport(tokenParam);
    const verdictLabel =
      report.verdict === "SAFE"
        ? "SAFE"
        : report.verdict === "CAUTION"
          ? "CAUTION"
          : "HIGH RISK";

    return NextResponse.json(
      {
        type: "action",
        icon: report.imageUrl || `${appBase}/favicon.ico`,
        title: `${report.name} (${report.symbol}) — ${verdictLabel} (${report.safetyScore}/100)`,
        description: `Price: ${formatUsdCompact(report.priceUsd)} | Liquidity: ${formatUsdCompact(report.totalReserveUsd)}. ${report.verdictSummary} Powered by CoinGecko API.`,
        label: `Check Another Token`,
        links: {
          actions: [
            {
              type: "external-link",
              label: `Open Full SolCheck Report`,
              href: `${appBase}/token/${encodeURIComponent(report.address)}`,
            },
            {
              type: "post",
              label: "Check Another Token",
              href: `${appBase}/api/actions/check?token={token}`,
              parameters: [
                {
                  name: "token",
                  label: "Solana Token Mint Address",
                  required: true,
                },
              ],
            },
          ],
        },
      },
      { headers: BLINK_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        type: "action",
        icon: `${appBase}/favicon.ico`,
        title: "SolCheck — Solana Token Safety Check",
        description:
          "Paste a Solana token mint address to run an instant CoinGecko liquidity and security check.",
        label: "Run Check",
        links: {
          actions: [
            {
              type: "post",
              label: "Run Safety Check",
              href: `${appBase}/api/actions/check?token={token}`,
              parameters: [
                {
                  name: "token",
                  label: "Solana Token Mint Address",
                  required: true,
                },
              ],
            },
          ],
        },
      },
      { headers: BLINK_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  const tokenParam = request.nextUrl.searchParams.get("token")?.trim() ?? "";

  if (!isValidSolanaAddress(tokenParam)) {
    return NextResponse.json(
      { message: "Please provide a valid Solana token mint address." },
      { status: 400, headers: BLINK_HEADERS }
    );
  }

  try {
    const report = await fetchSolanaTokenReport(tokenParam);
    const appBase =
      process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;

    return NextResponse.json(
      {
        type: "completed",
        icon: report.imageUrl || `${appBase}/favicon.ico`,
        title: `${report.symbol}: ${report.verdict} (${report.safetyScore}/100)`,
        description: `${report.verdictSummary} Liquidity: ${formatUsdCompact(report.totalReserveUsd)}. View full breakdown at ${appBase}/?token=${report.address}`,
      },
      { headers: BLINK_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not check token.";
    return NextResponse.json(
      { message },
      { status: 500, headers: BLINK_HEADERS }
    );
  }
}
