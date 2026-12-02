import { type NextRequest, NextResponse } from "next/server";
import {
  CoinGeckoApiError,
  CoinGeckoConfigError,
  fetchSolanaTokenReport,
  isValidSolanaAddress,
} from "@/lib/coingecko";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;

  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      {
        error: "Invalid Solana token mint address.",
        code: "INVALID_ADDRESS",
      },
      { status: 400 }
    );
  }

  try {
    const report = await fetchSolanaTokenReport(address);
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return NextResponse.json(
        {
          error: err.message,
          code: "API_KEY_MISSING",
        },
        { status: 503 }
      );
    }

    if (err instanceof CoinGeckoApiError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.status === 404 ? "TOKEN_NOT_FOUND" : "COINGECKO_ERROR",
        },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 }
      );
    }

    const message =
      err instanceof Error ? err.message : "Failed to inspect Solana token.";
    return NextResponse.json(
      { error: message, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
