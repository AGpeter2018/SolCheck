import { type NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/lib/coingecko";
import { scanSolanaWallet } from "@/lib/solana-rpc";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;

  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      {
        error: "Invalid Solana wallet address.",
        code: "INVALID_WALLET",
      },
      { status: 400 }
    );
  }

  try {
    const scan = await scanSolanaWallet(address);
    return NextResponse.json(scan, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to scan Solana wallet.";
    return NextResponse.json(
      { error: message, code: "RPC_ERROR" },
      { status: 502 }
    );
  }
}
