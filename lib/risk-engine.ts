import { formatUsdCompact } from "./client-utils";
export { formatUsdCompact };
import type {
  CanonicalStatus,
  CopycatWarning,
  HolderDistribution,
  PoolSummary,
  RiskSignal,
  SafetyVerdict,
  SwapSimulation,
  Token2022ExtensionFinding,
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
  copycatCheckPerformed?: boolean;
  canonicalStatus?: CanonicalStatus;
  isToken2022?: boolean | null;
  token2022Extensions?: Token2022ExtensionFinding[];
}

export function computeRiskAssessment(input: RawRiskInputs): {
  safetyScore: number;
  confidenceScore: number;
  missingChecks: string[];
  verdict: SafetyVerdict;
  verdictSummary: string;
  signals: RiskSignal[];
} {
  let score = 75;
  const signals: RiskSignal[] = [];
  const missingChecks: string[] = [];
  let availableEvidenceCount = 0;
  const totalEvidencePillars = 8;

  // 1. Mint & Freeze Authority checks
  if (input.mintAuthorityActive === true) {
    availableEvidenceCount += 1;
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
    availableEvidenceCount += 1;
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
    missingChecks.push("Mint authority status");
    signals.push({
      id: "mint-authority",
      category: "authority",
      label: "Mint Authority",
      severity: "info",
      headline: "Mint authority status unavailable",
      detail:
        "Authority metadata could not be verified. Check a Solana explorer before swapping large amounts.",
      impactScore: 0,
    });
  }

  if (input.freezeAuthorityActive === true) {
    availableEvidenceCount += 1;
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
    availableEvidenceCount += 1;
    score += 5;
    signals.push({
      id: "freeze-authority",
      category: "authority",
      label: "Freeze Authority",
      severity: "pass",
      headline: "Freeze authority is disabled",
      detail:
        "Wallets cannot be arbitrarily frozen from transferring or selling this token.",
      impactScore: +5,
    });
  } else {
    missingChecks.push("Freeze authority status");
    signals.push({
      id: "freeze-authority",
      category: "authority",
      label: "Freeze Authority",
      severity: "info",
      headline: "Freeze authority status unavailable",
      detail:
        "Freeze authority could not be verified on-chain or via metadata.",
      impactScore: 0,
    });
  }

  // 1b. Token-2022 Extensions Security Analysis
  const extensions = input.token2022Extensions ?? [];
  let hasDangerousToken2022Extension = false;
  for (const ext of extensions) {
    if (ext.impactScore !== 0) {
      score += ext.impactScore;
    }
    if (ext.severity === "danger") {
      hasDangerousToken2022Extension = true;
    }
    if (ext.severity !== "info" || ext.impactScore !== 0) {
      signals.push({
        id: `token2022-${ext.extension}`,
        category: "authority",
        label: `Token-2022 • ${ext.label}`,
        severity: ext.severity,
        headline: ext.implication,
        detail: ext.detail,
        impactScore: ext.impactScore,
      });
    }
  }

  // 2. Liquidity Depth & Pool Age
  const topPool = input.pools[0] ?? null;
  const effectiveLiquidity = Math.max(
    input.totalReserveUsd,
    topPool?.reserveUsd ?? 0
  );

  if (input.pools.length > 0 || input.totalReserveUsd > 0) {
    availableEvidenceCount += 1;
  } else {
    missingChecks.push("Active DEX pool liquidity");
  }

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
    availableEvidenceCount += 1;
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
        detail:
          "Launched within the past week; price discovery is still unstable.",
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
        detail:
          "Top liquidity pool has survived beyond the high-risk launch window.",
        impactScore: +5,
      });
    }
  } else {
    missingChecks.push("Pool creation age");
  }

  // 3. Holder Concentration
  const top10Pct = input.holders.top10Pct;
  if (top10Pct !== null) {
    availableEvidenceCount += 1;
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
  } else {
    missingChecks.push("Top holder distribution");
    signals.push({
      id: "holder-concentration",
      category: "holders",
      label: "Holder Concentration",
      severity: "info",
      headline: "Top holder concentration unavailable",
      detail:
        "Holder distribution data was not returned; cannot confirm whale share.",
      impactScore: 0,
    });
  }

  // 4. Recent Order Flow / Sell Pressure
  if (input.tradeFlow.sampleCount >= 5) {
    availableEvidenceCount += 1;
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
  } else {
    missingChecks.push("Recent DEX trade flow");
  }

  // 5. CoinGecko GT Score & Verified Metadata
  if (input.gtScore !== null) {
    availableEvidenceCount += 1;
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
        detail:
          "Composite token health score is weak relative to established Solana assets.",
        impactScore: -10,
      });
    }
  } else {
    missingChecks.push("CoinGecko GT Score");
  }

  if (!input.hasWebsitesOrSocials) {
    score -= 5;
    signals.push({
      id: "socials",
      category: "metadata",
      label: "Project Identity",
      severity: "warn",
      headline: "No verified website or social links indexed",
      detail:
        "Anonymous tokens without official links carry higher impersonation and rug risk.",
      impactScore: -5,
    });
  }

  // 6. Impersonation / Canonical Mint Check (never silently pass if check failed)
  if (input.copycatWarning || input.canonicalStatus === "impersonator_risk") {
    availableEvidenceCount += 1;
    score -= 25;
    signals.unshift({
      id: "copycat-check",
      category: "metadata",
      label: "Canonical Mint Check",
      severity: "danger",
      headline: input.copycatWarning
        ? `Possible copycat of ${input.copycatWarning.canonicalName} (${input.copycatWarning.canonicalSymbol})`
        : "Unverified mint matches a verified ticker",
      detail:
        input.copycatWarning?.reason ??
        "This mint is not verified while a canonical token shares its ticker.",
      impactScore: -25,
    });
  } else if (input.canonicalStatus === "unverified") {
    availableEvidenceCount += 1;
    signals.push({
      id: "copycat-check",
      category: "metadata",
      label: "Canonical Mint Check",
      severity: "warn",
      headline: "Unverified mint (not on Jupiter verified registry)",
      detail:
        "No higher-liquidity clone was found, but this mint is not on Jupiter's verified token list yet.",
      impactScore: 0,
    });
  } else if (input.copycatCheckPerformed !== false) {
    availableEvidenceCount += 1;
    signals.push({
      id: "copycat-check",
      category: "metadata",
      label: "Canonical Mint Check",
      severity: "pass",
      headline:
        input.canonicalStatus === "verified"
          ? "Verified canonical Solana mint"
          : "No higher-liquidity copycat found",
      detail:
        input.canonicalStatus === "verified"
          ? "This exact mint address is verified on Jupiter's canonical token registry."
          : "No competing Solana token sharing this symbol holds significantly deeper DEX liquidity.",
      impactScore: 0,
    });
  } else {
    missingChecks.push("Impersonation / copycat verification");
    signals.push({
      id: "copycat-check",
      category: "metadata",
      label: "Canonical Mint Check",
      severity: "info",
      headline: "Canonical & impersonation check unavailable",
      detail:
        "Registry and peer-symbol checks were unavailable during this run; verify the mint address manually.",
      impactScore: 0,
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const confidenceScore = Math.round(
    (availableEvidenceCount / totalEvidencePillars) * 100
  );

  let verdict: SafetyVerdict = "SAFE";
  const hasCriticalRisk =
    input.mintAuthorityActive === true ||
    input.freezeAuthorityActive === true ||
    hasDangerousToken2022Extension ||
    Boolean(input.copycatWarning);

  if (
    clampedScore < 45 ||
    hasDangerousToken2022Extension ||
    (hasCriticalRisk && clampedScore < 65)
  ) {
    verdict = "HIGH_RISK";
  } else if (
    clampedScore < 72 ||
    hasCriticalRisk ||
    confidenceScore < 55
  ) {
    verdict = "CAUTION";
  }

  let verdictSummary =
    verdict === "SAFE"
      ? "Healthy liquidity, disabled creator authorities, and balanced on-chain metrics. Standard market volatility still applies."
      : verdict === "CAUTION"
        ? "Some risk factors were detected (such as moderate concentration, young pool age, or thin depth). Double-check before swapping size."
        : "Multiple high-risk signals detected. Proceed with extreme caution or avoid swapping until risks are verified.";

  if (verdict === "CAUTION" && confidenceScore < 55 && !hasCriticalRisk && clampedScore >= 72) {
    verdictSummary =
      "Limited on-chain evidence was available for this token. Verify the missing checks below before swapping.";
  }

  return {
    safetyScore: clampedScore,
    confidenceScore,
    missingChecks,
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
