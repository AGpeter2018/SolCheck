import { verifyCanonicalMintViaJupiter } from "./jupiter";
import { computeRiskAssessment, parseBoolAuthority } from "./risk-engine";
import { inspectSolanaMintAccount } from "./solana-rpc";
import type {
  CopycatWarning,
  HolderDistribution,
  HolderEntry,
  PoolSummary,
  PriceTrendPoint,
  PriceTrendSummary,
  TokenCheckReport,
  TokenSearchResult,
  TradeFlowSummary,
} from "./types";

const CANONICAL_SOLANA_MINTS: Record<
  string,
  { address: string; name: string; symbol: string }
> = {
  SOL: {
    address: "So11111111111111111111111111111111111111112",
    name: "Wrapped SOL",
    symbol: "SOL",
  },
  USDC: {
    address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    name: "USD Coin",
    symbol: "USDC",
  },
  USDT: {
    address: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    name: "Tether USD",
    symbol: "USDT",
  },
  JUP: {
    address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    name: "Jupiter",
    symbol: "JUP",
  },
  BONK: {
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Bonk",
    symbol: "BONK",
  },
  WIF: {
    address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    name: "dogwifhat",
    symbol: "WIF",
  },
  PYTH: {
    address: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
    name: "Pyth Network",
    symbol: "PYTH",
  },
  RAY: {
    address: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
    name: "Raydium",
    symbol: "RAY",
  },
};

const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const DEMO_BASE = "https://api.coingecko.com/api/v3";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const reportCache = new Map<string, CacheEntry<TokenCheckReport>>();
const searchCache = new Map<string, CacheEntry<TokenSearchResult[]>>();

const CACHE_TTL_MS = 60_000;

export class CoinGeckoConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoinGeckoConfigError";
  }
}

export class CoinGeckoApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "CoinGeckoApiError";
    this.status = status;
  }
}

function getApiConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
  mode: "analyst" | "demo";
  hasKey: boolean;
} {
  const apiKey = process.env.COINGECKO_API_KEY?.trim() ?? "";
  const plan = (process.env.COINGECKO_API_PLAN ?? "analyst").toLowerCase();

  if (!apiKey) {
    return {
      baseUrl: DEMO_BASE,
      headers: { accept: "application/json" },
      mode: "demo",
      hasKey: false,
    };
  }

  if (plan === "demo") {
    return {
      baseUrl: DEMO_BASE,
      headers: {
        accept: "application/json",
        "x-cg-demo-api-key": apiKey,
      },
      mode: "demo",
      hasKey: true,
    };
  }

  return {
    baseUrl: PRO_BASE,
    headers: {
      accept: "application/json",
      "x-cg-pro-api-key": apiKey,
    },
    mode: "analyst",
    hasKey: true,
  };
}

async function cgFetch<T>(path: string): Promise<T> {
  const cfg = getApiConfig();
  const url = `${cfg.baseUrl}${path}`;

  const res = await fetch(url, {
    headers: cfg.headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    if ((res.status === 401 || res.status === 403) && !cfg.hasKey) {
      throw new CoinGeckoConfigError(
        "COINGECKO_API_KEY is not configured. Add your CoinGecko API key to .env.local to query Solana on-chain endpoints."
      );
    }
    throw new CoinGeckoApiError(
      `CoinGecko API error (${res.status}): ${bodyText.slice(0, 200)}`,
      res.status
    );
  }

  return (await res.json()) as T;
}

function toNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function isValidSolanaAddress(address: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address.trim());
}

export async function searchSolanaTokens(query: string): Promise<TokenSearchResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  const cached = searchCache.get(clean.toLowerCase());
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const raw = await cgFetch<{
    data?: Array<{
      id: string;
      attributes?: {
        address?: string;
        name?: string;
        base_token_price_usd?: string;
        reserve_in_usd?: string;
        volume_usd?: { h24?: string };
      };
      relationships?: {
        base_token?: { data?: { id?: string } };
        dex?: { data?: { id?: string } };
      };
    }>;
    included?: Array<{
      id: string;
      type: string;
      attributes?: {
        address?: string;
        name?: string;
        symbol?: string;
        image_url?: string;
      };
    }>;
  }>(`/onchain/search/pools?query=${encodeURIComponent(clean)}&network=solana&include=base_token,dex`);

  const includedMap = new Map<string, { address?: string; name?: string; symbol?: string; image_url?: string }>();
  for (const inc of raw.included ?? []) {
    if (inc.attributes) {
      includedMap.set(inc.id, inc.attributes);
    }
  }

  const seenTokens = new Set<string>();
  const results: TokenSearchResult[] = [];

  for (const pool of raw.data ?? []) {
    const baseTokenId = pool.relationships?.base_token?.data?.id ?? "";
    const tokenInfo = includedMap.get(baseTokenId);
    const tokenAddress =
      tokenInfo?.address ??
      (baseTokenId.startsWith("solana_") ? baseTokenId.replace("solana_", "") : "");

    if (!tokenAddress || seenTokens.has(tokenAddress)) continue;
    seenTokens.add(tokenAddress);

    const dexId = pool.relationships?.dex?.data?.id ?? null;
    const poolName = pool.attributes?.name ?? "";
    const inferredSymbol = poolName.split("/")[0]?.trim() ?? "TOKEN";

    results.push({
      address: tokenAddress,
      name: tokenInfo?.name ?? inferredSymbol,
      symbol: tokenInfo?.symbol ?? inferredSymbol,
      imageUrl: tokenInfo?.image_url ?? null,
      priceUsd: toNumber(pool.attributes?.base_token_price_usd),
      reserveUsd: toNumber(pool.attributes?.reserve_in_usd),
      volume24hUsd: toNumber(pool.attributes?.volume_usd?.h24),
      dex: dexId ? dexId.replace(/_/g, " ") : null,
      poolAddress: pool.attributes?.address ?? null,
    });

    if (results.length >= 12) break;
  }

  // Sort highest-liquidity pools first so authentic tokens lead search results
  results.sort((a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0));
  const trimmed = results.slice(0, 8);

  searchCache.set(clean.toLowerCase(), {
    value: trimmed,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return trimmed;
}

export async function fetchSolanaTokenReport(address: string): Promise<TokenCheckReport> {
  const cleanAddress = address.trim();
  const cached = reportCache.get(cleanAddress);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const cfg = getApiConfig();

  const [tokenRes, infoRes, poolsRes, holdersRes, tradesRes, rpcMintRes] =
    await Promise.allSettled([
      cgFetch<{ data?: { attributes?: Record<string, unknown> } }>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(cleanAddress)}`
      ),
      cgFetch<{ data?: { attributes?: Record<string, unknown> } }>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(cleanAddress)}/info`
      ),
      cgFetch<{
        data?: Array<{
          attributes?: Record<string, unknown>;
          relationships?: { dex?: { data?: { id?: string } } };
        }>;
      }>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(cleanAddress)}/pools?page=1`
      ),
      cgFetch<{
        data?: {
          attributes?: {
            holders?: Array<{
              rank?: number;
              address?: string;
              label?: string | null;
              amount?: string | number;
              percentage?: string | number;
              value?: string | number;
            }>;
          };
        };
      }>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(cleanAddress)}/top_holders?holders=10`
      ),
      cgFetch<{
        data?: Array<{
          attributes?: {
            kind?: string;
            volume_in_usd?: string | number;
          };
        }>;
      }>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(cleanAddress)}/trades`
      ),
      inspectSolanaMintAccount(cleanAddress),
    ]);

  // If primary token endpoint failed with config or 404, propagate meaningfully
  if (tokenRes.status === "rejected") {
    if (tokenRes.reason instanceof CoinGeckoConfigError) {
      throw tokenRes.reason;
    }
    if (
      tokenRes.reason instanceof CoinGeckoApiError &&
      tokenRes.reason.status === 404
    ) {
      throw new CoinGeckoApiError(
        "Token address not found on Solana in CoinGecko's on-chain index.",
        404
      );
    }
    if (infoRes.status === "rejected" && poolsRes.status === "rejected") {
      throw tokenRes.reason;
    }
  }

  const tokenAttr =
    tokenRes.status === "fulfilled"
      ? (tokenRes.value.data?.attributes ?? {})
      : {};
  const infoAttr =
    infoRes.status === "fulfilled"
      ? (infoRes.value.data?.attributes ?? {})
      : {};

  // Parse pools
  const rawPools =
    poolsRes.status === "fulfilled" ? (poolsRes.value.data ?? []) : [];
  const pools: PoolSummary[] = rawPools.slice(0, 6).map((p) => {
    const attr = p.attributes ?? {};
    const createdAt =
      typeof attr.pool_created_at === "string" ? attr.pool_created_at : null;
    const ageDays = createdAt
      ? Math.max(0, (Date.now() - Date.parse(createdAt)) / (1000 * 60 * 60 * 24))
      : null;

    const txObj = (attr.transactions as Record<string, { buys?: number; sells?: number }> | undefined)?.h24;
    const volObj = attr.volume_usd as { h24?: string | number } | undefined;
    const priceChangeObj = attr.price_change_percentage as { h24?: string | number } | undefined;
    const dexId = p.relationships?.dex?.data?.id ?? "solana-dex";

    return {
      address: typeof attr.address === "string" ? attr.address : "",
      name: typeof attr.name === "string" ? attr.name : "Liquidity Pool",
      dex: dexId.replace(/_/g, " "),
      reserveUsd: toNumber(attr.reserve_in_usd) ?? 0,
      volume24hUsd: toNumber(volObj?.h24) ?? 0,
      priceChange24hPct: toNumber(priceChangeObj?.h24),
      createdAt,
      ageDays: ageDays !== null && Number.isFinite(ageDays) ? ageDays : null,
      buys24h: txObj?.buys ?? 0,
      sells24h: txObj?.sells ?? 0,
    };
  });

  // Parse holder distribution (combining /top_holders and /info.holders)
  const infoHolders = infoAttr.holders as
    | {
        count?: number;
        distribution_percentage?: {
          top_10?: string | number;
          "11_20"?: string | number;
          "21_40"?: string | number;
          rest?: string | number;
        };
      }
    | undefined;

  const rawTopHolders =
    holdersRes.status === "fulfilled"
      ? (holdersRes.value.data?.attributes?.holders ?? [])
      : [];

  const topHolders: HolderEntry[] = rawTopHolders.map((h, idx) => ({
    rank: h.rank ?? idx + 1,
    address: h.address ?? "",
    label: h.label ?? null,
    amount: toNumber(h.amount) ?? 0,
    percentage: toNumber(h.percentage) ?? 0,
    valueUsd: toNumber(h.value),
  }));

  const summedTop10FromList =
    topHolders.length > 0
      ? topHolders.reduce((sum, item) => sum + item.percentage, 0)
      : null;

  const holders: HolderDistribution = {
    holderCount: infoHolders?.count ?? null,
    top10Pct:
      toNumber(infoHolders?.distribution_percentage?.top_10) ?? summedTop10FromList,
    top11To20Pct: toNumber(infoHolders?.distribution_percentage?.["11_20"]),
    top21To40Pct: toNumber(infoHolders?.distribution_percentage?.["21_40"]),
    restPct: toNumber(infoHolders?.distribution_percentage?.rest),
    topHolders,
  };

  // Parse recent trades
  const rawTrades =
    tradesRes.status === "fulfilled" ? (tradesRes.value.data ?? []) : [];
  let buyCount = 0;
  let sellCount = 0;
  let buyVolumeUsd = 0;
  let sellVolumeUsd = 0;
  let largestTradeUsd = 0;

  for (const t of rawTrades) {
    const kind = t.attributes?.kind;
    const vol = toNumber(t.attributes?.volume_in_usd) ?? 0;
    if (vol > largestTradeUsd) largestTradeUsd = vol;
    if (kind === "buy") {
      buyCount += 1;
      buyVolumeUsd += vol;
    } else if (kind === "sell") {
      sellCount += 1;
      sellVolumeUsd += vol;
    }
  }

  const totalTradeVol = buyVolumeUsd + sellVolumeUsd;
  const tradeFlow: TradeFlowSummary = {
    sampleCount: buyCount + sellCount,
    buyCount,
    sellCount,
    buyVolumeUsd,
    sellVolumeUsd,
    buyPressurePct: totalTradeVol > 0 ? (buyVolumeUsd / totalTradeVol) * 100 : 50,
    largestTradeUsd,
  };

  // Token attributes & authorities
  const tokenVol = tokenAttr.volume_usd as { h24?: string | number } | undefined;
  const websites = Array.isArray(infoAttr.websites)
    ? (infoAttr.websites as string[]).filter((u) => typeof u === "string" && u.length > 0)
    : [];
  const twitterHandle =
    typeof infoAttr.twitter_handle === "string" && infoAttr.twitter_handle.trim() !== ""
      ? infoAttr.twitter_handle.trim()
      : null;
  const telegramHandle =
    typeof infoAttr.telegram_handle === "string" && infoAttr.telegram_handle.trim() !== ""
      ? infoAttr.telegram_handle.trim()
      : null;

  const rpcMint =
    rpcMintRes.status === "fulfilled" ? rpcMintRes.value : null;

  const mintAuthorityActive =
    rpcMint?.mintAuthorityActive ?? parseBoolAuthority(infoAttr.mint_authority);
  const freezeAuthorityActive =
    rpcMint?.freezeAuthorityActive ?? parseBoolAuthority(infoAttr.freeze_authority);
  const isToken2022 =
    rpcMint !== null
      ? rpcMint.isToken2022
      : typeof infoAttr.is_token_2022 === "boolean"
        ? infoAttr.is_token_2022
        : null;
  const token2022Extensions = rpcMint?.extensions ?? [];
  const onChainSource: TokenCheckReport["onChainSource"] =
    rpcMint !== null ? "solana-rpc" : "coingecko-only";

  const totalReserveUsd =
    toNumber(tokenAttr.total_reserve_in_usd) ??
    pools.reduce((acc, p) => acc + p.reserveUsd, 0);

  const volume24hUsd =
    toNumber(tokenVol?.h24) ??
    (pools.length > 0 ? pools.reduce((acc, p) => acc + p.volume24hUsd, 0) : null);

  const priceChange24hPct = pools[0]?.priceChange24hPct ?? null;
  const gtScore = toNumber(infoAttr.gt_score);

  const tokenName =
    (typeof tokenAttr.name === "string" && tokenAttr.name) ||
    (typeof infoAttr.name === "string" && infoAttr.name) ||
    "Unknown Token";
  const tokenSymbol =
    (typeof tokenAttr.symbol === "string" && tokenAttr.symbol) ||
    (typeof infoAttr.symbol === "string" && infoAttr.symbol) ||
    "SPL";

  const copycatPromise = (async (): Promise<{
    warning: CopycatWarning | null;
    performed: boolean;
    canonicalStatus: TokenCheckReport["canonicalStatus"];
    canonicalSource: TokenCheckReport["canonicalSource"];
  }> => {
    const upperSymbol = tokenSymbol.trim().toUpperCase();
    const knownCanonical = CANONICAL_SOLANA_MINTS[upperSymbol];

    if (knownCanonical && knownCanonical.address !== cleanAddress) {
      return {
        performed: true,
        canonicalStatus: "impersonator_risk",
        canonicalSource: "jupiter-verified-registry",
        warning: {
          canonicalAddress: knownCanonical.address,
          canonicalName: knownCanonical.name,
          canonicalSymbol: knownCanonical.symbol,
          canonicalReserveUsd: null,
          reason: `This mint uses the ticker "${tokenSymbol}", which belongs to the verified ${knownCanonical.name} token on Solana. Verify the mint address carefully—this could be an impersonator.`,
        },
      };
    }

    // 1. Authoritative Jupiter Verified Token Registry check
    const jupCheck = await verifyCanonicalMintViaJupiter(cleanAddress, tokenSymbol);
    if (jupCheck.status === "verified") {
      return {
        performed: true,
        canonicalStatus: "verified",
        canonicalSource: "jupiter-verified-registry",
        warning: null,
      };
    }
    if (jupCheck.status === "impersonator_risk" && jupCheck.warning) {
      return {
        performed: true,
        canonicalStatus: "impersonator_risk",
        canonicalSource: "jupiter-verified-registry",
        warning: jupCheck.warning,
      };
    }

    // 2. Peer liquidity comparison fallback via CoinGecko search
    if (upperSymbol.length >= 2 && upperSymbol !== "SPL") {
      try {
        const peers = await searchSolanaTokens(tokenSymbol);
        const strongerMatch = peers.find(
          (p) =>
            p.address !== cleanAddress &&
            p.symbol.trim().toUpperCase() === upperSymbol &&
            (p.reserveUsd ?? 0) >= Math.max(totalReserveUsd * 3, 50_000) &&
            (p.reserveUsd ?? 0) > totalReserveUsd
        );
        if (strongerMatch) {
          return {
            performed: true,
            canonicalStatus: "impersonator_risk",
            canonicalSource: "coingecko-liquidity",
            warning: {
              canonicalAddress: strongerMatch.address,
              canonicalName: strongerMatch.name,
              canonicalSymbol: strongerMatch.symbol,
              canonicalReserveUsd: strongerMatch.reserveUsd,
              reason: `Another Solana token with the symbol "${strongerMatch.symbol}" (${strongerMatch.name}) has significantly deeper liquidity. Make sure this isn't a copycat mint.`,
            },
          };
        }
        return {
          performed: true,
          canonicalStatus:
            jupCheck.status === "unverified" ? "unverified" : "verified",
          canonicalSource:
            jupCheck.status === "unverified"
              ? "jupiter-verified-registry"
              : "coingecko-liquidity",
          warning: null,
        };
      } catch {
        if (jupCheck.status === "unverified") {
          return {
            performed: true,
            canonicalStatus: "unverified",
            canonicalSource: "jupiter-verified-registry",
            warning: null,
          };
        }
        return {
          performed: false,
          canonicalStatus: "unavailable",
          canonicalSource: "unavailable",
          warning: null,
        };
      }
    }

    return {
      performed: jupCheck.status !== "unavailable",
      canonicalStatus: jupCheck.status,
      canonicalSource: jupCheck.source,
      warning: null,
    };
  })();

  const priceTrendPromise = (async (): Promise<PriceTrendSummary | null> => {
    const topPoolAddr = pools[0]?.address;
    if (!topPoolAddr) return null;

    try {
      const ohlcvRaw = await cgFetch<{
        data?: {
          attributes?: {
            ohlcv_list?: Array<[number, number, number, number, number, number]>;
          };
        };
      }>(
        `/onchain/networks/solana/pools/${encodeURIComponent(topPoolAddr)}/ohlcv/hour?aggregate=4&limit=42`
      );

      const rawList = ohlcvRaw.data?.attributes?.ohlcv_list ?? [];
      const points: PriceTrendPoint[] = rawList
        .filter((row) => Array.isArray(row) && row.length >= 6 && Number.isFinite(row[4]))
        .map((row) => ({
          timestamp: Number(row[0]),
          close: Number(row[4]),
          volume: Number(row[5]) || 0,
        }))
        .sort((a, b) => a.timestamp - b.timestamp);

      if (points.length < 2) return null;

      const firstClose = points[0].close;
      const lastClose = points[points.length - 1].close;
      const highUsd = Math.max(...points.map((p) => p.close));
      const lowUsd = Math.min(...points.map((p) => p.close));
      const changePct =
        firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;
      const drawdownFromHighPct =
        highUsd > 0 ? ((lastClose - highUsd) / highUsd) * 100 : 0;

      let headline = `Trading near ${changePct >= 0 ? "+" : ""}${changePct.toFixed(1)}% over the past 7 days.`;
      if (drawdownFromHighPct <= -50) {
        headline = `Down ${Math.abs(drawdownFromHighPct).toFixed(0)}% from its 7-day peak — steep post-spike pullback.`;
      } else if (changePct >= 15) {
        headline = `Strong upward trend (+${changePct.toFixed(1)}% over 7 days) from recent lows.`;
      } else if (changePct <= -15) {
        headline = `Trending down (${changePct.toFixed(1)}% over 7 days); watch for continued selling.`;
      } else {
        headline = `Relatively steady 7-day range (${changePct >= 0 ? "+" : ""}${changePct.toFixed(1)}%).`;
      }

      return {
        timeframeLabel: "7-Day",
        changePct,
        highUsd,
        lowUsd,
        drawdownFromHighPct,
        headline,
        points,
      };
    } catch {
      return null;
    }
  })();

  const [copycatResult, priceTrend] = await Promise.all([
    copycatPromise,
    priceTrendPromise,
  ]);
  const copycatWarning = copycatResult.warning;

  const risk = computeRiskAssessment({
    totalReserveUsd,
    volume24hUsd,
    priceChange24hPct,
    gtScore,
    mintAuthorityActive,
    freezeAuthorityActive,
    pools,
    holders,
    tradeFlow,
    hasWebsitesOrSocials:
      websites.length > 0 || twitterHandle !== null || telegramHandle !== null,
    copycatWarning,
    copycatCheckPerformed: copycatResult.performed,
    canonicalStatus: copycatResult.canonicalStatus,
    isToken2022,
    token2022Extensions,
  });

  const report: TokenCheckReport = {
    address: cleanAddress,
    name: tokenName,
    symbol: tokenSymbol,
    imageUrl:
      (typeof infoAttr.image_url === "string" && infoAttr.image_url) ||
      (typeof tokenAttr.image_url === "string" && tokenAttr.image_url) ||
      null,
    decimals: toNumber(tokenAttr.decimals) ?? rpcMint?.decimals ?? null,
    priceUsd: toNumber(tokenAttr.price_usd),
    priceChange24hPct,
    fdvUsd: toNumber(tokenAttr.fdv_usd),
    marketCapUsd: toNumber(tokenAttr.market_cap_usd),
    volume24hUsd,
    totalReserveUsd,
    gtScore,
    gtVerified:
      typeof infoAttr.gt_verified === "boolean" ? infoAttr.gt_verified : null,
    mintAuthorityActive,
    freezeAuthorityActive,
    isToken2022,
    token2022Extensions,
    onChainSource,
    websites,
    twitterHandle,
    telegramHandle,
    copycatWarning,
    canonicalStatus: copycatResult.canonicalStatus,
    canonicalSource: copycatResult.canonicalSource,
    verdict: risk.verdict,
    safetyScore: risk.safetyScore,
    confidenceScore: risk.confidenceScore,
    missingChecks: risk.missingChecks,
    verdictSummary: risk.verdictSummary,
    signals: risk.signals,
    pools,
    holders,
    tradeFlow,
    priceTrend,
    apiMode: cfg.mode,
    analystDataAvailable:
      holdersRes.status === "fulfilled" || tradesRes.status === "fulfilled",
    checkedAt: new Date().toISOString(),
  };

  reportCache.set(cleanAddress, {
    value: report,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return report;
}

export async function fetchMultiTokenMarketData(
  addresses: string[]
): Promise<
  Map<
    string,
    {
      name: string | null;
      symbol: string | null;
      imageUrl: string | null;
      priceUsd: number | null;
      reserveUsd: number | null;
    }
  >
> {
  const result = new Map<
    string,
    {
      name: string | null;
      symbol: string | null;
      imageUrl: string | null;
      priceUsd: number | null;
      reserveUsd: number | null;
    }
  >();

  const unique = Array.from(new Set(addresses.filter(isValidSolanaAddress))).slice(
    0,
    30
  );
  if (unique.length === 0) return result;

  try {
    const joined = unique.join(",");
    const raw = await cgFetch<{
      data?: Array<{
        attributes?: {
          address?: string;
          name?: string;
          symbol?: string;
          image_url?: string;
          price_usd?: string | number;
          total_reserve_in_usd?: string | number;
        };
      }>;
    }>(`/onchain/networks/solana/tokens/multi/${encodeURIComponent(joined)}`);

    for (const item of raw.data ?? []) {
      const addr = item.attributes?.address;
      if (!addr) continue;
      result.set(addr, {
        name: item.attributes?.name ?? null,
        symbol: item.attributes?.symbol ?? null,
        imageUrl: item.attributes?.image_url ?? null,
        priceUsd: toNumber(item.attributes?.price_usd),
        reserveUsd: toNumber(item.attributes?.total_reserve_in_usd),
      });
    }
  } catch {
    // Gracefully return partial/empty enrichment if multi endpoint is rate-limited
  }

  return result;
}
