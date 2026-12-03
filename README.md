# SolCheck — Pre-Swap Solana Token Safety Guard

**SolCheck** is a consumer-friendly Solana token safety, liquidity, and swap-guard web app built for the **Long Tail Hackathon (Consumer Apps Track)** by **CoinGecko API & Superteam**.

Instead of overwhelming everyday users with 10-tab trading terminals, SolCheck translates raw Solana on-chain metrics into a **0–100 Safety Score**, a **SAFE / CAUTION / HIGH RISK** verdict, plain-English explanations, copycat impersonation checks, a 7-day price trend sparkline, and a live Jupiter quote guard.

---

## Key Features

- **Plain-English Safety Verdict (0–100):** Evaluates mint/freeze authorities, DEX pool liquidity & age, top-10 holder concentration, recent buy/sell flow, and CoinGecko GT score.
- **Live Jupiter Quote vs. CoinGecko Price Guard:** Simulates swap impact and compares live `USDC -> Token` Jupiter execution quotes against CoinGecko spot prices to catch high slippage or no-route traps before you trade.
- **Fake / Copycat Token Detector:** Flags impersonator mints sharing popular Solana tickers (`SOL`, `USDC`, `JUP`, `BONK`, `WIF`, etc.) or competing against 3x+ deeper-liquidity peers, with 1-click navigation to the canonical mint.
- **7-Day Pool OHLCV Trend Sparkline:** Summarizes 7-day price movement, highs/lows, and post-spike pullbacks from CoinGecko pool OHLCV candles.
- **Solana Wallet Audit (`/wallet`):** Connects Phantom, Solflare, or Backpack (or scans any pasted Solana address) to audit SPL and Token-2022 holdings.
- **Interactive Solana Blinks (`/api/actions/check`):** Generates shareable Solana Actions / Blinks with an in-app preview modal and 1-click X sharing.

---

## How CoinGecko API is Used

SolCheck queries CoinGecko's Onchain API (`network=solana`) from Next.js server-side Route Handlers (`lib/coingecko.ts`) with 60-second response caching so API keys are never exposed to the browser:

- `GET /onchain/search/pools?network=solana` — Token search by symbol or name, sorted by pool liquidity.
- `GET /onchain/networks/solana/tokens/{address}` — Live token USD price, FDV, market cap, 24h volume, and aggregated liquidity reserve.
- `GET /onchain/networks/solana/tokens/{address}/info` — Contract authority metadata (`mint_authority`, `freeze_authority`), GeckoTerminal score (`gt_score`), holder distribution brackets, and verified project links.
- `GET /onchain/networks/solana/tokens/{address}/pools` — Top DEX liquidity pools (Raydium, Orca, Meteora), pool age, and 24h transaction counts.
- `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/hour` — 7-day 4h OHLCV candles for the price trend sparkline and drawdown analysis.
- `GET /onchain/networks/solana/tokens/{address}/top_holders` — Top holder ownership percentages to detect whale concentration.
- `GET /onchain/networks/solana/tokens/{address}/trades` — Recent on-chain swaps to measure live buy vs. sell pressure.
- `GET /onchain/networks/solana/tokens/multi/{addresses}` — Batch pricing and liquidity enrichment for scanned Solana wallets.

All market and on-chain data displayed in the app is attributed to **CoinGecko API** (`https://www.coingecko.com/en/api`).

---

## How Solana is Used

1. **Solana On-Chain Token & Pool Analysis:** Evaluates SPL and Token-2022 mints on Solana mainnet, checking mint/freeze authority flags, pool creation age, DEX reserve depth, and constant-product swap impact.
2. **Jupiter Swap Quote Verification (`app/api/quote/route.ts`):** Queries Jupiter's quote API for `USDC -> Token` routes and compares execution price against CoinGecko spot price.
3. **Wallet Scanner (`lib/solana-rpc.ts` & `app/wallet/page.tsx`):** Connects to Phantom, Solflare, or Backpack wallets (or scans any pasted Solana public address) via Solana JSON-RPC (`getBalance` and `getParsedTokenAccountsByOwner` for SPL + Token-2022 programs).
4. **Solana Actions / Blinks (`app/api/actions/check/route.ts` & `app/actions.json/route.ts`):** Exposes a spec-compliant Solana Action endpoint with an interactive Blink preview modal.

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and add your CoinGecko API key:

```bash
cp .env.example .env.local
```

```env
COINGECKO_API_KEY=your_coingecko_api_key_here
COINGECKO_API_PLAN=analyst
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> Never commit `.env.local` or real API keys to Git.

### 3. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Attribution

Market & on-chain DEX data **Powered by [CoinGecko API](https://www.coingecko.com/en/api)**.
