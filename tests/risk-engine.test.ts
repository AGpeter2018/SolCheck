import assert from "node:assert/strict";
import test from "node:test";
import {
  computeRiskAssessment,
  DEFAULT_RISK_PROFILE,
  evaluatePreSwapDecision,
  parseBoolAuthority,
  simulateSwapImpact,
} from "../lib/risk-engine";
import type { HolderDistribution, PoolSummary, TradeFlowSummary } from "../lib/types";

const healthyPool: PoolSummary = {
  address: "pool111111111111111111111111111111111111111",
  name: "JUP / USDC",
  dex: "raydium",
  reserveUsd: 1_200_000,
  volume24hUsd: 850_000,
  priceChange24hPct: 4.5,
  createdAt: "2024-01-31T00:00:00Z",
  ageDays: 300,
  buys24h: 1200,
  sells24h: 950,
};

const distributedHolders: HolderDistribution = {
  holderCount: 45_000,
  top10Pct: 22.4,
  top11To20Pct: 8.1,
  top21To40Pct: 9.5,
  restPct: 60.0,
  topHolders: [],
};

const balancedFlow: TradeFlowSummary = {
  sampleCount: 20,
  buyCount: 11,
  sellCount: 9,
  buyVolumeUsd: 15_000,
  sellVolumeUsd: 13_000,
  buyPressurePct: 53.6,
  largestTradeUsd: 4_500,
};

test("computeRiskAssessment marks established liquid token as SAFE", () => {
  const result = computeRiskAssessment({
    totalReserveUsd: 1_200_000,
    volume24hUsd: 850_000,
    priceChange24hPct: 4.5,
    gtScore: 88,
    mintAuthorityActive: false,
    freezeAuthorityActive: false,
    pools: [healthyPool],
    holders: distributedHolders,
    tradeFlow: balancedFlow,
    hasWebsitesOrSocials: true,
    copycatWarning: null,
  });

  assert.equal(result.verdict, "SAFE");
  assert.ok(result.safetyScore >= 85);
  assert.ok(result.signals.some((s) => s.id === "copycat-check" && s.severity === "pass"));
});

test("computeRiskAssessment flags active mint & freeze authority as HIGH_RISK", () => {
  const result = computeRiskAssessment({
    totalReserveUsd: 40_000,
    volume24hUsd: 12_000,
    priceChange24hPct: -12,
    gtScore: 40,
    mintAuthorityActive: true,
    freezeAuthorityActive: true,
    pools: [{ ...healthyPool, reserveUsd: 40_000, ageDays: 2 }],
    holders: { ...distributedHolders, top10Pct: 72 },
    tradeFlow: { ...balancedFlow, buyPressurePct: 20 },
    hasWebsitesOrSocials: false,
    copycatWarning: null,
  });

  assert.equal(result.verdict, "HIGH_RISK");
  assert.ok(result.safetyScore < 45);
  assert.ok(result.signals.some((s) => s.id === "mint-authority" && s.severity === "danger"));
  assert.ok(result.signals.some((s) => s.id === "freeze-authority" && s.severity === "danger"));
});

test("computeRiskAssessment penalizes possible copycat token", () => {
  const result = computeRiskAssessment({
    totalReserveUsd: 60_000,
    volume24hUsd: 25_000,
    priceChange24hPct: 5,
    gtScore: 60,
    mintAuthorityActive: false,
    freezeAuthorityActive: false,
    pools: [{ ...healthyPool, reserveUsd: 60_000, ageDays: 14 }],
    holders: distributedHolders,
    tradeFlow: balancedFlow,
    hasWebsitesOrSocials: true,
    copycatWarning: {
      canonicalAddress: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
      canonicalName: "Jupiter",
      canonicalSymbol: "JUP",
      canonicalReserveUsd: 10_000_000,
      reason: "Another JUP mint has significantly deeper liquidity.",
    },
  });

  assert.notEqual(result.verdict, "SAFE");
  assert.equal(result.signals[0]?.id, "copycat-check");
  assert.equal(result.signals[0]?.severity, "danger");
});

test("simulateSwapImpact classifies pool depth tiers accurately", () => {
  assert.equal(simulateSwapImpact(250, 1_000_000).riskLabel, "Low Impact");
  assert.equal(simulateSwapImpact(500, 50_000).riskLabel, "Moderate Slippage");
  assert.equal(simulateSwapImpact(5_000, 50_000).riskLabel, "High Slippage");
  assert.equal(simulateSwapImpact(100, 0).riskLabel, "Illiquid");
});

test("parseBoolAuthority handles CoinGecko authority strings accurately", () => {
  assert.equal(parseBoolAuthority("no"), false);
  assert.equal(parseBoolAuthority("false"), false);
  assert.equal(parseBoolAuthority("revoked"), false);
  assert.equal(parseBoolAuthority(null), false);
  assert.equal(parseBoolAuthority("yes"), true);
  assert.equal(parseBoolAuthority("true"), true);
  assert.equal(
    parseBoolAuthority("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"),
    true
  );
  assert.equal(parseBoolAuthority(undefined), null);
});

test("computeRiskAssessment lowers confidence and avoids silent passes when checks are missing", () => {
  const result = computeRiskAssessment({
    totalReserveUsd: 500_000,
    volume24hUsd: 100_000,
    priceChange24hPct: null,
    gtScore: null,
    mintAuthorityActive: null,
    freezeAuthorityActive: null,
    pools: [],
    holders: {
      holderCount: null,
      top10Pct: null,
      top11To20Pct: null,
      top21To40Pct: null,
      restPct: null,
      topHolders: [],
    },
    tradeFlow: {
      sampleCount: 0,
      buyCount: 0,
      sellCount: 0,
      buyVolumeUsd: 0,
      sellVolumeUsd: 0,
      buyPressurePct: 50,
      largestTradeUsd: 0,
    },
    hasWebsitesOrSocials: true,
    copycatWarning: null,
    copycatCheckPerformed: false,
  });

  assert.equal(result.verdict, "CAUTION");
  assert.ok(result.confidenceScore < 55);
  assert.ok(result.missingChecks.includes("Mint authority status"));
  assert.ok(result.missingChecks.includes("Impersonation / copycat verification"));
  assert.equal(
    result.signals.find((s) => s.id === "copycat-check")?.severity,
    "info"
  );
});

test("computeRiskAssessment flags dangerous Token-2022 extensions", () => {
  const result = computeRiskAssessment({
    totalReserveUsd: 500_000,
    volume24hUsd: 200_000,
    priceChange24hPct: 2,
    gtScore: 80,
    mintAuthorityActive: false,
    freezeAuthorityActive: false,
    pools: [healthyPool],
    holders: distributedHolders,
    tradeFlow: balancedFlow,
    hasWebsitesOrSocials: true,
    copycatWarning: null,
    copycatCheckPerformed: true,
    isToken2022: true,
    token2022Extensions: [
      {
        extension: "permanentDelegate",
        label: "Permanent Delegate Enabled",
        severity: "danger",
        implication: "Authority can seize or burn tokens from any wallet",
        detail: "Delegate can move tokens without owner approval.",
        impactScore: -25,
      },
      {
        extension: "transferFeeConfig",
        label: "Transfer Fee (6.00%)",
        severity: "danger",
        implication: "Every buy, sell, or transfer loses a 6.00% tax",
        detail: "High protocol fee active.",
        impactScore: -20,
      },
    ],
  });

  assert.equal(result.verdict, "HIGH_RISK");
  assert.ok(
    result.signals.some((s) => s.id === "token2022-permanentDelegate" && s.impactScore === -25)
  );
});

test("evaluatePreSwapDecision returns PROCEED, REVIEW, and STOP based on profile and exposure", () => {
  const safeDecision = evaluatePreSwapDecision({
    tokenAddress: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    tokenSymbol: "JUP",
    safetyScore: 90,
    verdict: "SAFE",
    hasCopycatWarning: false,
    swapUsd: 200,
    estimatedSlippagePct: 0.2,
    profile: DEFAULT_RISK_PROFILE,
    walletScan: {
      walletAddress: "11111111111111111111111111111111",
      solBalance: 5,
      solValueUsd: 1000,
      totalUsdValue: 2000,
      holdings: [],
      scannedAt: new Date().toISOString(),
    },
    txSimulationStatus: "passed",
  });
  assert.equal(safeDecision.status, "PROCEED");

  const reviewDecision = evaluatePreSwapDecision({
    tokenAddress: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    tokenSymbol: "JUP",
    safetyScore: 90,
    verdict: "SAFE",
    hasCopycatWarning: false,
    swapUsd: 400,
    estimatedSlippagePct: 0.2,
    profile: { ...DEFAULT_RISK_PROFILE, maxTokenExposurePct: 15 },
    walletScan: {
      walletAddress: "11111111111111111111111111111111",
      solBalance: 5,
      solValueUsd: 1000,
      totalUsdValue: 1000,
      holdings: [],
      scannedAt: new Date().toISOString(),
    },
  });
  assert.equal(reviewDecision.status, "REVIEW");

  const stopDecision = evaluatePreSwapDecision({
    tokenAddress: "FakeMint11111111111111111111111111111111111",
    tokenSymbol: "JUP",
    safetyScore: 40,
    verdict: "HIGH_RISK",
    hasCopycatWarning: true,
    swapUsd: 100,
    estimatedSlippagePct: 0.5,
    profile: DEFAULT_RISK_PROFILE,
    walletScan: null,
  });
  assert.equal(stopDecision.status, "STOP");
});

test("evaluatePreSwapDecision computes post-swap exposure, high-risk aggregate, concentration, and stale/unpriced warnings", () => {
  const staleTime = new Date(Date.now() - 20 * 60_000).toISOString();
  const decision = evaluatePreSwapDecision({
    tokenAddress: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    tokenSymbol: "JUP",
    safetyScore: 90,
    verdict: "SAFE",
    hasCopycatWarning: false,
    swapUsd: 200,
    estimatedSlippagePct: 0.2,
    profile: DEFAULT_RISK_PROFILE,
    walletScan: {
      walletAddress: "11111111111111111111111111111111",
      solBalance: 2,
      solValueUsd: 400,
      totalUsdValue: 1000,
      holdings: [
        {
          mint: "ThinToken1111111111111111111111111111111111",
          amount: 100,
          decimals: 6,
          symbol: "THIN",
          name: "Thin Token",
          imageUrl: null,
          priceUsd: 5,
          valueUsd: 500,
          reserveUsd: 5_000,
        },
        {
          mint: "Unpriced11111111111111111111111111111111111",
          amount: 50,
          decimals: 6,
          symbol: "UNP",
          name: "Unpriced",
          imageUrl: null,
          priceUsd: null,
          valueUsd: null,
          reserveUsd: null,
        },
      ],
      scannedAt: staleTime,
    },
  });

  assert.equal(decision.projectedExposurePct, 20);
  assert.equal(decision.highRiskExposurePct, 50);
  assert.equal(decision.topHoldingSymbol, "THIN");
  assert.equal(decision.diversificationLabel, "Moderate Concentration");
  assert.equal(decision.unpricedHoldingsCount, 1);
  assert.equal(decision.isStaleWalletScan, true);
  assert.equal(decision.status, "REVIEW");
});
