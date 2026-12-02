import { fetchMultiTokenMarketData, isValidSolanaAddress } from "./coingecko";
import type { WalletHolding, WalletScanResult } from "./types";

const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
const WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";
const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

async function rpcCall<T>(method: string, params: unknown[]): Promise<T> {
  const endpoint = process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Solana RPC HTTP error (${res.status})`);
  }

  const json = (await res.json()) as {
    result?: T;
    error?: { message?: string };
  };

  if (json.error) {
    throw new Error(json.error.message || "Solana RPC call failed");
  }

  if (json.result === undefined) {
    throw new Error("Empty Solana RPC response");
  }

  return json.result;
}

interface ParsedTokenAccountValue {
  account?: {
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: {
            uiAmount?: number | null;
            decimals?: number;
          };
        };
      };
    };
  };
}

export async function scanSolanaWallet(
  walletAddress: string
): Promise<WalletScanResult> {
  const cleanWallet = walletAddress.trim();
  if (!isValidSolanaAddress(cleanWallet)) {
    throw new Error("Invalid Solana wallet address format.");
  }

  const [balanceRes, splRes, token2022Res] = await Promise.allSettled([
    rpcCall<{ value: number }>("getBalance", [cleanWallet]),
    rpcCall<{ value: ParsedTokenAccountValue[] }>(
      "getParsedTokenAccountsByOwner",
      [cleanWallet, { programId: TOKEN_PROGRAM_ID }, { encoding: "jsonParsed" }]
    ),
    rpcCall<{ value: ParsedTokenAccountValue[] }>(
      "getParsedTokenAccountsByOwner",
      [
        cleanWallet,
        { programId: TOKEN_2022_PROGRAM_ID },
        { encoding: "jsonParsed" },
      ]
    ),
  ]);

  const lamports =
    balanceRes.status === "fulfilled" ? balanceRes.value.value : 0;
  const solBalance = lamports / 1_000_000_000;

  const rawAccounts: ParsedTokenAccountValue[] = [
    ...(splRes.status === "fulfilled" ? splRes.value.value : []),
    ...(token2022Res.status === "fulfilled" ? token2022Res.value.value : []),
  ];

  const mergedAmounts = new Map<
    string,
    { amount: number; decimals: number }
  >();

  for (const item of rawAccounts) {
    const info = item.account?.data?.parsed?.info;
    const mint = info?.mint;
    const uiAmount = info?.tokenAmount?.uiAmount ?? 0;
    const decimals = info?.tokenAmount?.decimals ?? 0;
    if (!mint || uiAmount <= 0) continue;

    const existing = mergedAmounts.get(mint);
    if (existing) {
      existing.amount += uiAmount;
    } else {
      mergedAmounts.set(mint, { amount: uiAmount, decimals });
    }
  }

  const mintAddresses = Array.from(mergedAmounts.keys());
  const enrichAddresses = Array.from(
    new Set([WRAPPED_SOL_MINT, ...mintAddresses])
  );

  const marketMap = await fetchMultiTokenMarketData(enrichAddresses);
  const solMeta = marketMap.get(WRAPPED_SOL_MINT);
  const solPrice = solMeta?.priceUsd ?? null;
  const solValueUsd = solPrice !== null ? solBalance * solPrice : null;

  const holdings: WalletHolding[] = [];
  for (const [mint, { amount, decimals }] of mergedAmounts.entries()) {
    const meta = marketMap.get(mint);
    const priceUsd = meta?.priceUsd ?? null;
    const valueUsd = priceUsd !== null ? amount * priceUsd : null;

    holdings.push({
      mint,
      amount,
      decimals,
      symbol: meta?.symbol ?? null,
      name: meta?.name ?? null,
      imageUrl: meta?.imageUrl ?? null,
      priceUsd,
      valueUsd,
      reserveUsd: meta?.reserveUsd ?? null,
    });
  }

  // Sort by known USD value descending, then by amount
  holdings.sort((a, b) => {
    const valA = a.valueUsd ?? -1;
    const valB = b.valueUsd ?? -1;
    if (valA !== valB) return valB - valA;
    return b.amount - a.amount;
  });

  const totalTokensUsd = holdings.reduce(
    (sum, item) => sum + (item.valueUsd ?? 0),
    0
  );

  return {
    walletAddress: cleanWallet,
    solBalance,
    solValueUsd,
    totalUsdValue: totalTokensUsd + (solValueUsd ?? 0),
    holdings: holdings.slice(0, 25),
    scannedAt: new Date().toISOString(),
  };
}
