import { type NextRequest, NextResponse } from "next/server";
import {
  CoinGeckoApiError,
  CoinGeckoConfigError,
  searchSolanaTokens,
} from "@/lib/coingecko";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";

  if (q.trim().length < 2) {
    return NextResponse.json({ results: [] }, { status: 200 });
  }

  try {
    const results = await searchSolanaTokens(q);
    return NextResponse.json({ results }, { status: 200 });
  } catch (err) {
    if (err instanceof CoinGeckoConfigError) {
      return NextResponse.json(
        { error: err.message, code: "API_KEY_MISSING" },
        { status: 503 }
      );
    }
    if (err instanceof CoinGeckoApiError) {
      return NextResponse.json(
        { error: err.message, code: "COINGECKO_ERROR" },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Token search failed.";
    return NextResponse.json(
      { error: message, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
