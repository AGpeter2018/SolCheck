export type SafetyVerdict = "SAFE" | "CAUTION" | "HIGH_RISK";

export type SignalSeverity = "pass" | "warn" | "danger" | "info";

export interface RiskSignal {
  id: string;
  category: "authority" | "liquidity" | "holders" | "activity" | "metadata";
  label: string;
  severity: SignalSeverity;
  headline: string;
  detail: string;
  impactScore: number;
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number | null;
  createdAt: string | null;
  ageDays: number | null;
  buys24h: number;
  sells24h: number;
}

export interface HolderEntry {
  rank: number;
  address: string;
  label: string | null;
  amount: number;
  percentage: number;
  valueUsd: number | null;
}

export interface HolderDistribution {
  holderCount: number | null;
  top10Pct: number | null;
  top11To20Pct: number | null;
  top21To40Pct: number | null;
  restPct: number | null;
  topHolders: HolderEntry[];
}

export interface TradeFlowSummary {
  sampleCount: number;
  buyCount: number;
  sellCount: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  buyPressurePct: number;
  largestTradeUsd: number;
}

export interface SwapSimulation {
  swapUsd: number;
  poolReserveUsd: number;
  estimatedImpactPct: number;
  riskLabel: "Low Impact" | "Moderate Slippage" | "High Slippage" | "Illiquid";
  plainEnglish: string;
}

export interface CopycatWarning {
  canonicalAddress: string;
  canonicalName: string;
  canonicalSymbol: string;
  canonicalReserveUsd: number | null;
  reason: string;
}

export interface PriceTrendPoint {
  timestamp: number;
  close: number;
  volume: number;
}

export interface PriceTrendSummary {
  timeframeLabel: string;
  changePct: number;
  highUsd: number;
  lowUsd: number;
  drawdownFromHighPct: number;
  headline: string;
  points: PriceTrendPoint[];
}

export interface Token2022ExtensionFinding {
  extension: string;
  label: string;
  severity: SignalSeverity;
  implication: string;
  detail: string;
  impactScore: number;
}

export interface OnChainMintInspection {
  program: "spl-token" | "token-2022" | "unknown";
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  decimals: number | null;
  isToken2022: boolean;
  extensions: Token2022ExtensionFinding[];
}

export type CanonicalStatus =
  | "verified"
  | "unverified"
  | "impersonator_risk"
  | "unavailable";

export interface TokenCheckReport {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  decimals: number | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  totalReserveUsd: number;
  gtScore: number | null;
  gtVerified: boolean | null;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  isToken2022: boolean | null;
  token2022Extensions: Token2022ExtensionFinding[];
  onChainSource: "solana-rpc" | "coingecko-only";
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  copycatWarning: CopycatWarning | null;
  canonicalStatus: CanonicalStatus;
  canonicalSource: "jupiter-verified-registry" | "coingecko-liquidity" | "unavailable";
  verdict: SafetyVerdict;
  safetyScore: number;
  confidenceScore: number;
  missingChecks: string[];
  verdictSummary: string;
  signals: RiskSignal[];
  pools: PoolSummary[];
  holders: HolderDistribution;
  tradeFlow: TradeFlowSummary;
  priceTrend: PriceTrendSummary | null;
  apiMode: "analyst" | "demo";
  analystDataAvailable: boolean;
  checkedAt: string;
}

export interface TokenSearchResult {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  dex: string | null;
  poolAddress: string | null;
}

export interface WalletHolding {
  mint: string;
  amount: number;
  decimals: number;
  symbol: string | null;
  name: string | null;
  imageUrl: string | null;
  priceUsd: number | null;
  valueUsd: number | null;
  reserveUsd: number | null;
}

export interface WalletScanResult {
  walletAddress: string;
  solBalance: number;
  solValueUsd: number | null;
  totalUsdValue: number;
  holdings: WalletHolding[];
  scannedAt: string;
}

export interface PersonalRiskProfile {
  maxSwapUsd: number;
  maxTokenExposurePct: number;
  minSafetyScore: number;
  maxSlippagePct: number;
}

export type PreSwapDecisionStatus = "PROCEED" | "REVIEW" | "STOP";

export interface PreSwapDecision {
  status: PreSwapDecisionStatus;
  headline: string;
  reasons: string[];
  currentExposurePct: number | null;
  projectedExposurePct: number | null;
  portfolioTotalUsd: number | null;
  highRiskExposurePct: number | null;
  topHoldingSymbol: string | null;
  topHoldingPct: number | null;
  diversificationLabel: "Well-Diversified" | "Moderate Concentration" | "Concentrated" | null;
  unpricedHoldingsCount: number;
  isStaleWalletScan: boolean;
  dataWarnings: string[];
}

export interface JupiterQuoteCheck {
  outputMint: string;
  usdAmount: number;
  noRoute: boolean;
  sameAsset?: boolean;
  tokensOut: number | null;
  impliedPriceUsd: number | null;
  coingeckoPriceUsd: number | null;
  priceGapPct: number | null;
  jupiterPriceImpactPct: number | null;
  routeLabels: string[];
  guardStatus: "ALIGNED" | "CAUTION" | "BLOCKED_WARNING";
  guardHeadline: string;
  guardDetail: string;
  jupiterSwapUrl: string;
  error?: string;
}
