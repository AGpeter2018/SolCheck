import { formatUsdCompact } from "./client-utils";
export { formatUsdCompact };
import type {
  CopycatWarning,
  HolderDistribution,
  PoolSummary,
  RiskSignal,
  SafetyVerdict,
  SwapSimulation,
  TradeFlowSummary,
} from "./types";

export function parseBoolAuthority(val: unknown): boolean | null {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (
      normalized === "" ||
      normalized === "no" ||
      normalized === "false" ||
      normalized === "0" ||
      normalized === "null" ||
      normalized === "none" ||
      normalized === "revoked" ||
      normalized === "disabled" ||
      normalized === "renounced"
    ) {
      return false;
    }
    if (
      normalized === "yes" ||
      normalized === "true" ||
      normalized === "1" ||
      normalized === "enabled" ||
      normalized === "active" ||
      /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(val.trim())
    ) {
      return true;
    }
    return null;
  }
  if (val === null) return false;
  return null;
}

export interface RawRiskInputs {
  totalReserveUsd: number;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  gtScore: number | null;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  pools: PoolSummary[];
  holders: HolderDistribution;
  tradeFlow: TradeFlowSummary;
  hasWebsitesOrSocials: boolean;
  copycatWarning?: CopycatWarning | null;
}

export function computeRiskAssessment(input: RawRiskInputs): {
  safetyScore: number;
  verdict: SafetyVerdict;
  verdictSummary: string;
  signals: RiskSignal[];
} {
  let score = 75;
  const signals: RiskSignal[] = [];

  // 1. Mint & Freeze Authority checks
  if (input.mintAuthorityActive === true) {
    score -= 30;
    signals.push({
      id: "mint-authority",
      category: "authority",
      label: "Mint Authority",
      severity: "danger",
      headline: "Creator can still mint unlimited tokens",
      detail:
        "Mint authority is active on-chain. The token deployer can print new supply at any time, diluting holders.",
      impactScore: -30,
    });
  } else if (input.mintAuthorityActive === false) {
    score += 10;
    signals.push({
      id: "mint-authority",
      category: "authority",
      label: "Mint Authority",
      severity: "pass",
      headline: "Mint authority is revoked (fixed supply)",
      detail:
        "No new tokens can be minted by the deployer, protecting supply against sudden inflation.",
      impactScore: +10,
    });
  } else {
    signals.push({
      id: "mint-authority",
      category: "authority",
      label: "Mint Authority",
      severity: "info",
      headline: "Mint authority status unavailable",
      detail:
        "Authority metadata was not returned for this token. Verify on a Solana explorer before swapping large amounts.",
      impactScore: 0,
    });
  }

  if (input.freezeAuthorityActive === true) {
    score -= 25;
    signals.push({
      id: "freeze-authority",
      category: "authority",
      label: "Freeze Authority",
      severity: "danger",
      headline: "Creator can freeze wallet transfers",
      detail:
        "Freeze authority is enabled. Your tokens could be locked inside your wallet so you cannot sell.",
      impactScore: -25,
    });
  } else if (input.freezeAuthorityActive === false) {
    score += 5;
    signals.push({
      id: "freeze-authority",
      category: "authority",
      label: "Freeze Authority",
      severity: "pass",
      headline: "Freeze authority is disabled",
      detail: "Wallets cannot be arbitrarily frozen from transferring or selling this token.",
      impactScore: +5,
    });
  }

  // 2. Liquidity Depth & Pool Age
  const topPool = input.pools[0] ?? null;
  const effectiveLiquidity = Math.max(
    input.totalReserveUsd,
    topPool?.reserveUsd ?? 0
  );

  if (effectiveLiquidity >= 250_000) {
    score += 10;
    signals.push({
      id: "liquidity-depth",
      category: "liquidity",
      label: "Pool Liquidity",
      severity: "pass",
      headline: `Deep liquidity (${formatUsdCompact(effectiveLiquidity)})`,
      detail:
        "Strong DEX reserves mean everyday swaps execute with minimal slippage.",
      impactScore: +10,
    });
  } else if (effectiveLiquidity >= 25_000) {
    signals.push({
      id: "liquidity-depth",
      category: "liquidity",
      label: "Pool Liquidity",
      severity: "warn",
      headline: `Moderate liquidity (${formatUsdCompact(effectiveLiquidity)})`,
      detail:
        "Fine for small swaps ($50–$500), but larger trades may suffer noticeable price impact.",
      impactScore: 0,
    });
  } else {
    score -= 25;
    signals.push({
      id: "liquidity-depth",
      category: "liquidity",
      label: "Pool Liquidity",
      severity: "danger",
      headline: `Very thin liquidity (${formatUsdCompact(effectiveLiquidity)})`,
      detail:
        "Low DEX reserves create severe slippage risk and make it easy for small sells to crash the price.",
      impactScore: -25,
    });
  }

  if (topPool?.ageDays !== null && topPool?.ageDays !== undefined) {
    if (topPool.ageDays < 1) {
      score -= 15;
      signals.push({
        id: "pool-age",
        category: "liquidity",
        label: "Pool Age",
        severity: "danger",
        headline: "Brand-new pool (less than 24 hours old)",
        detail:
          "Newly launched pools carry the highest rug-pull and extreme volatility risk.",
        impactScore: -15,
      });
    } else if (topPool.ageDays < 7) {
      score -= 5;
      signals.push({
        id: "pool-age",
        category: "liquidity",
        label: "Pool Age",
        severity: "warn",
        headline: `Young pool (${topPool.ageDays.toFixed(1)} days old)`,
        detail: "Launched within the past week; price discovery is still unstable.",
        impactScore: -5,
      });
    } else {
      score += 5;
      signals.push({
        id: "pool-age",
        category: "liquidity",
        label: "Pool Age",
        severity: "pass",
        headline: `Established pool (${Math.floor(topPool.ageDays)} days old)`,
        detail: "Top liquidity pool has survived beyond the high-risk launch window.",
        impactScore: +5,
      });
    }
  }

  // 3. Holder Concentration
  const top10Pct = input.holders.top10Pct;
  if (top10Pct !== null) {
    if (top10Pct >= 65) {
      score -= 22;
      signals.push({
        id: "holder-concentration",
        category: "holders",
        label: "Holder Concentration",
        severity: "danger",
        headline: `Top 10 wallets hold ${top10Pct.toFixed(1)}% of supply`,
        detail:
          "Heavy whale or insider concentration. A single large holder exiting could wipe out pool liquidity.",
        impactScore: -22,
      });
    } else if (top10Pct >= 35) {
      score -= 8;
      signals.push({
        id: "holder-concentration",
        category: "holders",
        label: "Holder Concentration",
        severity: "warn",
        headline: `Top 10 wallets hold ${top10Pct.toFixed(1)}% of supply`,
        detail:
          "Moderate concentration. Check whether top addresses are exchange/LP vaults before sizing up.",
        impactScore: -8,
      });
    } else {
      score += 8;
      signals.push({
        id: "holder-concentration",
        category: "holders",
        label: "Holder Concentration",
        severity: "pass",
        headline: `Well-distributed supply (top 10 hold ${top10Pct.toFixed(1)}%)`,
        detail: "No small group of wallets dominates circulating token ownership.",
        impactScore: +8,
      });
    }
  }

  // 4. Recent Order Flow / Sell Pressure
  if (input.tradeFlow.sampleCount >= 5) {
    const buyPct = input.tradeFlow.buyPressurePct;
    if (buyPct < 28) {
      score -= 10;
      signals.push({
        id: "order-flow",
        category: "activity",
        label: "Recent Order Flow",
        severity: "warn",
        headline: `Heavy sell pressure (${(100 - buyPct).toFixed(0)}% recent volume is sells)`,
        detail:
          "Recent DEX trades lean strongly toward selling. Buying into heavy outflows increases short-term downside.",
        impactScore: -10,
      });
    } else {
      signals.push({
        id: "order-flow",
        category: "activity",
        label: "Recent Order Flow",
        severity: "pass",
        headline: `Balanced trading flow (${buyPct.toFixed(0)}% buy volume)`,
        detail: `Observed ${input.tradeFlow.buyCount} buys vs ${input.tradeFlow.sellCount} sells across recent on-chain trades.`,
        impactScore: 0,
      });
    }
  }

  // 5. CoinGecko GT Score & Verified Metadata
  if (input.gtScore !== null) {
    if (input.gtScore >= 75) {
      score += 5;
      signals.push({
        id: "gt-score",
        category: "metadata",
        label: "CoinGecko GT Score",
        severity: "pass",
        headline: `Strong CoinGecko GT Score (${input.gtScore.toFixed(0)}/100)`,
        detail:
          "GeckoTerminal composite score evaluates pool depth, transaction health, token age, and metadata completeness.",
        impactScore: +5,
      });
    } else if (input.gtScore < 45) {
      score -= 10;
      signals.push({
        id: "gt-score",
        category: "metadata",
        label: "CoinGecko GT Score",
        severity: "warn",
        headline: `Low CoinGecko GT Score (${input.gtScore.toFixed(0)}/100)`,
        detail: "Composite token health score is weak relative to established Solana assets.",
        impactScore: -10,
      });
    }
  }

  if (!input.hasWebsitesOrSocials) {
    score -= 5;
    signals.push({
      id: "socials",
      category: "metadata",
      label: "Project Identity",
      severity: "warn",
      headline: "No verified website or social links indexed",
      detail: "Anonymous tokens without official links carry higher impersonation and rug risk.",
      impactScore: -5,
    });
  }

  if (input.copycatWarning) {
    score -= 25;
    signals.unshift({
      id: "copycat-check",
      category: "metadata",
      label: "Impersonation Check",
      severity: "danger",
      headline: `Possible copycat of ${input.copycatWarning.canonicalName} (${input.copycatWarning.canonicalSymbol})`,
      detail: input.copycatWarning.reason,
      impactScore: -25,
    });
  } else {
    signals.push({
      id: "copycat-check",
      category: "metadata",
      label: "Impersonation Check",
      severity: "pass",
      headline: "No higher-liquidity copycat found",
      detail:
        "No competing Solana token sharing this symbol holds significantly deeper DEX liquidity.",
      impactScore: 0,
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));

  let verdict: SafetyVerdict = "SAFE";
  const hasCriticalAuthorityRisk =
    input.mintAuthorityActive === true ||
    input.freezeAuthorityActive === true ||
    Boolean(input.copycatWarning);

  if (clampedScore < 45 || (hasCriticalAuthorityRisk && clampedScore < 65)) {
    verdict = "HIGH_RISK";
  } else if (clampedScore < 72 || hasCriticalAuthorityRisk) {
    verdict = "CAUTION";
  }

  const verdictSummary =
    verdict === "SAFE"
      ? "Healthy liquidity, disabled creator authorities, and balanced on-chain metrics. Standard market volatility still applies."
      : verdict === "CAUTION"
        ? "Some risk factors were detected (such as moderate concentration, young pool age, or thin depth). Double-check before swapping size."
        : "Multiple high-risk signals detected. Proceed with extreme caution or avoid swapping until risks are verified.";

  return {
    safetyScore: clampedScore,
    verdict,
    verdictSummary,
    signals,
  };
}

export function simulateSwapImpact(
  swapUsd: number,
  poolReserveUsd: number
): SwapSimulation {
  const safeSwap = Math.max(0, swapUsd);
  if (poolReserveUsd <= 0) {
    return {
      swapUsd: safeSwap,
      poolReserveUsd: 0,
      estimatedImpactPct: 100,
      riskLabel: "Illiquid",
      plainEnglish:
        "No active liquidity reserve was found for this token. A swap may fail or incur extreme slippage.",
    };
  }

  // Constant-product AMM one-sided depth approximation: half of pool reserve is quote asset
  const quoteReserve = poolReserveUsd / 2;
  const impactPct = Math.min(99.9, (safeSwap / (quoteReserve + safeSwap)) * 100);

  if (impactPct < 0.5) {
    return {
      swapUsd: safeSwap,
      poolReserveUsd,
      estimatedImpactPct: impactPct,
      riskLabel: "Low Impact",
      plainEnglish: `A ${formatUsdCompact(safeSwap)} swap uses less than 0.5% of pool depth. Expect minimal price slippage.`,
    };
  }

  if (impactPct < 2.5) {
    return {
      swapUsd: safeSwap,
      poolReserveUsd,
      estimatedImpactPct: impactPct,
      riskLabel: "Moderate Slippage",
      plainEnglish: `A ${formatUsdCompact(safeSwap)} swap could move the pool price by ~${impactPct.toFixed(2)}%. Consider splitting into smaller swaps.`,
    };
  }

  return {
    swapUsd: safeSwap,
    poolReserveUsd,
    estimatedImpactPct: impactPct,
    riskLabel: "High Slippage",
    plainEnglish: `Warning: A ${formatUsdCompact(safeSwap)} trade is too large for this pool (~${impactPct.toFixed(1)}% estimated slippage). You will lose significant value on entry/exit.`,
  };
}
