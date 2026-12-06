import type { CanonicalStatus, CopycatWarning } from "./types";

interface JupiterTokenEntry {
  id?: string;
  address?: string;
  name?: string;
  symbol?: string;
  isVerified?: boolean;
  tags?: string[];
}

interface CanonicalLookupResult {
  status: CanonicalStatus;
  source: "jupiter-verified-registry" | "unavailable";
  warning: CopycatWarning | null;
}

const JUPITER_TOKENS_SEARCH_URL = "https://api.jup.ag/tokens/v2/search";
const canonicalCache = new Map<
  string,
  { value: CanonicalLookupResult; expiresAt: number }
>();
const CACHE_TTL_MS = 5 * 60_000;

function isEntryVerified(entry: JupiterTokenEntry): boolean {
  return (
    entry.isVerified === true ||
    (Array.isArray(entry.tags) &&
      entry.tags.some((t) => t.toLowerCase() === "verified"))
  );
}

function getEntryMint(entry: JupiterTokenEntry): string {
  return (entry.id ?? entry.address ?? "").trim();
}

export async function verifyCanonicalMintViaJupiter(
  mintAddress: string,
  symbol: string
): Promise<CanonicalLookupResult> {
  const cleanMint = mintAddress.trim();
  const upperSymbol = symbol.trim().toUpperCase();
  const cacheKey = `${cleanMint}:${upperSymbol}`;

  const cached = canonicalCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const mintRes = await fetch(
      `${JUPITER_TOKENS_SEARCH_URL}?query=${encodeURIComponent(cleanMint)}`,
      {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      }
    );

    if (!mintRes.ok) {
      return { status: "unavailable", source: "unavailable", warning: null };
    }

    const mintList = (await mintRes.json()) as JupiterTokenEntry[];
    const exactMatch = Array.isArray(mintList)
      ? mintList.find((item) => getEntryMint(item) === cleanMint)
      : undefined;

    if (exactMatch && isEntryVerified(exactMatch)) {
      const result: CanonicalLookupResult = {
        status: "verified",
        source: "jupiter-verified-registry",
        warning: null,
      };
      canonicalCache.set(cacheKey, {
        value: result,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return result;
    }

    // Exact mint is not verified — check if a verified token shares the same symbol
    if (upperSymbol.length >= 2 && upperSymbol !== "SPL") {
      const symbolRes = await fetch(
        `${JUPITER_TOKENS_SEARCH_URL}?query=${encodeURIComponent(upperSymbol)}`,
        {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(4000),
          cache: "no-store",
        }
      );

      if (symbolRes.ok) {
        const symbolList = (await symbolRes.json()) as JupiterTokenEntry[];
        const verifiedPeer = Array.isArray(symbolList)
          ? symbolList.find(
              (item) =>
                getEntryMint(item) !== cleanMint &&
                (item.symbol ?? "").trim().toUpperCase() === upperSymbol &&
                isEntryVerified(item)
            )
          : undefined;

        if (verifiedPeer) {
          const canonicalMint = getEntryMint(verifiedPeer);
          const result: CanonicalLookupResult = {
            status: "impersonator_risk",
            source: "jupiter-verified-registry",
            warning: {
              canonicalAddress: canonicalMint,
              canonicalName: verifiedPeer.name ?? upperSymbol,
              canonicalSymbol: verifiedPeer.symbol ?? upperSymbol,
              canonicalReserveUsd: null,
              reason: `This mint is unverified, while Jupiter's verified token registry lists ${verifiedPeer.name ?? upperSymbol} (${verifiedPeer.symbol ?? upperSymbol}) at ${canonicalMint.slice(0, 6)}...${canonicalMint.slice(-4)}.`,
            },
          };
          canonicalCache.set(cacheKey, {
            value: result,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          return result;
        }
      }
    }

    const unverifiedResult: CanonicalLookupResult = {
      status: "unverified",
      source: "jupiter-verified-registry",
      warning: null,
    };
    canonicalCache.set(cacheKey, {
      value: unverifiedResult,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return unverifiedResult;
  } catch {
    return { status: "unavailable", source: "unavailable", warning: null };
  }
}
