import { fetchMultiTokenMarketData, isValidSolanaAddress } from "./coingecko";
import type {
  OnChainMintInspection,
  Token2022ExtensionFinding,
  WalletHolding,
  WalletScanResult,
} from "./types";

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

interface ParsedMintExtension {
  extension?: string;
  state?: Record<string, unknown>;
}

interface ParsedMintAccountResult {
  value: {
    owner?: string;
    data?: {
      parsed?: {
        type?: string;
        info?: {
          decimals?: number;
          mintAuthority?: string | null;
          freezeAuthority?: string | null;
          extensions?: ParsedMintExtension[];
        };
      };
    };
  } | null;
}

function analyzeToken2022Extension(
  ext: ParsedMintExtension
): Token2022ExtensionFinding | null {
  const name = ext.extension ?? "";
  const state = ext.state ?? {};

  if (name === "permanentDelegate") {
    const delegate =
      typeof state.delegate === "string" && state.delegate.trim() !== ""
        ? state.delegate.trim()
        : null;
    if (!delegate) {
      return {
        extension: name,
        label: "Permanent Delegate (Revoked)",
        severity: "info",
        implication: "Permanent delegate extension is present with no active delegate.",
        detail: "No wallet currently holds permanent delegate authority.",
        impactScore: 0,
      };
    }
    return {
      extension: name,
      label: "Permanent Delegate Enabled",
      severity: "danger",
      implication: "Authority can seize or burn tokens from any wallet",
      detail: `Delegate ${delegate.slice(0, 5)}...${delegate.slice(-4)} can transfer or burn tokens directly out of any holder's wallet without their signature.`,
      impactScore: -25,
    };
  }

  if (name === "transferFeeConfig") {
    const newer = state.newerTransferFee as
      | { transferFeeBasisPoints?: number; maximumFee?: string | number }
      | undefined;
    const older = state.olderTransferFee as
      | { transferFeeBasisPoints?: number; maximumFee?: string | number }
      | undefined;
    const bps =
      newer?.transferFeeBasisPoints ?? older?.transferFeeBasisPoints ?? 0;
    const pct = bps / 100;

    if (bps <= 0) {
      return {
        extension: name,
        label: "Transfer Fee Config (0%)",
        severity: "info",
        implication: "0% protocol transfer fee currently configured",
        detail:
          typeof state.transferFeeConfigAuthority === "string" &&
          state.transferFeeConfigAuthority
            ? "Transfer fee is currently 0%, though a fee config authority remains active and could raise it later."
            : "Transfer fee is 0% and fee config authority is revoked.",
        impactScore:
          typeof state.transferFeeConfigAuthority === "string" &&
          state.transferFeeConfigAuthority
            ? -5
            : 0,
      };
    }

    const highFee = pct >= 5;
    return {
      extension: name,
      label: `Transfer Fee (${pct.toFixed(2)}%)`,
      severity: highFee ? "danger" : "warn",
      implication: `Every buy, sell, or transfer loses a ${pct.toFixed(2)}% tax`,
      detail: `Token-2022 transferFeeConfig deducts ${pct.toFixed(2)}% (${bps} bps) on every on-chain transfer, reducing net swap output.`,
      impactScore: highFee ? -20 : -8,
    };
  }

  if (name === "transferHook") {
    const programId =
      typeof state.programId === "string" && state.programId.trim() !== ""
        ? state.programId.trim()
        : null;
    if (!programId) return null;
    return {
      extension: name,
      label: "Custom Transfer Hook",
      severity: "warn",
      implication: "External program runs custom code on every transfer",
      detail: `Program ${programId.slice(0, 5)}...${programId.slice(-4)} executes on every swap/transfer and could enforce allowlists or block sells.`,
      impactScore: -12,
    };
  }

  if (name === "defaultAccountState") {
    const accountState = String(state.accountState ?? "").toLowerCase();
    if (accountState === "frozen") {
      return {
        extension: name,
        label: "Default State: Frozen",
        severity: "danger",
        implication: "New buyer wallets start frozen by default",
        detail:
          "Newly created token accounts start in a frozen state, preventing sells or transfers unless thawed by the creator.",
        impactScore: -20,
      };
    }
    return null;
  }

  if (name === "nonTransferable") {
    return {
      extension: name,
      label: "Non-Transferable Token",
      severity: "danger",
      implication: "Tokens cannot be sold or transferred after receipt",
      detail:
        "This Token-2022 mint is marked non-transferable (soulbound); holders cannot send or sell it on DEXs.",
      impactScore: -30,
    };
  }

  if (name === "mintCloseAuthority") {
    const closeAuth =
      typeof state.closeAuthority === "string" && state.closeAuthority.trim() !== ""
        ? state.closeAuthority.trim()
        : null;
    if (!closeAuth) return null;
    return {
      extension: name,
      label: "Mint Close Authority Active",
      severity: "warn",
      implication: "Authority can close mint if circulating supply hits zero",
      detail: `Close authority (${closeAuth.slice(0, 5)}...${closeAuth.slice(-4)}) is enabled on this mint.`,
      impactScore: -5,
    };
  }

  if (name === "metadataPointer" || name === "tokenMetadata") {
    return {
      extension: name,
      label: name === "tokenMetadata" ? "On-Chain Token Metadata" : "Metadata Pointer",
      severity: "info",
      implication: "Standard Token-2022 metadata extension",
      detail: "Stores token name, symbol, and URI directly on-chain.",
      impactScore: 0,
    };
  }

  return null;
}

export async function inspectSolanaMintAccount(
  mintAddress: string
): Promise<OnChainMintInspection | null> {
  const cleanMint = mintAddress.trim();
  if (!isValidSolanaAddress(cleanMint)) return null;

  try {
    const res = await rpcCall<ParsedMintAccountResult>("getAccountInfo", [
      cleanMint,
      { encoding: "jsonParsed" },
    ]);

    const value = res?.value;
    if (!value) return null;

    const owner = value.owner ?? "";
    const isToken2022 = owner === TOKEN_2022_PROGRAM_ID;
    const program: OnChainMintInspection["program"] = isToken2022
      ? "token-2022"
      : owner === TOKEN_PROGRAM_ID
        ? "spl-token"
        : "unknown";

    const info = value.data?.parsed?.info;
    if (!info) {
      return {
        program,
        mintAuthorityActive: null,
        freezeAuthorityActive: null,
        decimals: null,
        isToken2022,
        extensions: [],
      };
    }

    const rawExtensions = Array.isArray(info.extensions) ? info.extensions : [];
    const extensions = rawExtensions
      .map(analyzeToken2022Extension)
      .filter((item): item is Token2022ExtensionFinding => item !== null);

    return {
      program,
      mintAuthorityActive:
        info.mintAuthority === undefined ? null : Boolean(info.mintAuthority),
      freezeAuthorityActive:
        info.freezeAuthority === undefined ? null : Boolean(info.freezeAuthority),
      decimals: typeof info.decimals === "number" ? info.decimals : null,
      isToken2022,
      extensions,
    };
  } catch {
    return null;
  }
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
