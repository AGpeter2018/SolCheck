# SolCheck — Pre-Swap Solana Token Safety Guard

**SolCheck** is a consumer-friendly Solana token safety, liquidity, and swap-guard web app built for the **Long Tail Hackathon (Consumer Apps Track)** by **CoinGecko API & Superteam**.

Instead of overwhelming everyday users with 10-tab trading terminals, SolCheck translates raw Solana on-chain metrics into a **0–100 Safety Score**, a **SAFE / CAUTION / HIGH RISK** verdict, a **3-second beginner Yes/No answer strip**, copycat impersonation checks, a 7-day price trend sparkline, and a live Jupiter quote guard.

---

## Screenshots

### 1. Token Safety Score (`92/100`), 3-Second Beginner Strip & Action Briefing
![SolCheck Token Safety Verdict and Beginner Briefing](./public/images/photo_2026-12-04_00-25-31.jpg)

### 2. Plain-English Safety Breakdown (Authorities, Liquidity, Holders & Order Flow)
![SolCheck Plain-English Safety Breakdown](./public/images/photo_2026-12-04_00-25-40.jpg)

### 3. Before You Swap — Price & Slippage Guard with Live Jupiter Route Check
![SolCheck Before You Swap and Live Jupiter Quote Guard](./public/images/photo_2026-12-04_00-25-26.jpg)

### 4. Solana Wallet Audit (`/wallet`)
![SolCheck Solana Wallet Audit](./public/images/photo_2026-12-04_00-25-21.jpg)

---

## Built From 1 Dec Onwards

This repository was initialized on `2026-11-21` (`0067035`) with a blank `create-next-app` template. **All SolCheck features, API routes, UI, and tests were built from `2026-12-02` onwards:**

- **2026-12-02 (`93e0463`) — Core SolCheck Engine & Multi-Page App Router UI:**
  - Server-side CoinGecko Onchain API client (`lib/coingecko.ts`) with 60s caching.
  - Plain-English risk scoring engine & AMM slippage simulator (`lib/risk-engine.ts`).
  - Dynamic token report pages (`/token/[address]`), wallet audit page (`/wallet`), Solana JSON-RPC wallet scanner (`lib/solana-rpc.ts`), and Solana Actions/Blinks endpoints (`/api/actions/check`, `/actions.json`).
- **2026-12-02 (`2b9c00b`) — Live Jupiter Quote vs. CoinGecko Price Guard:**
  - Added `/api/quote` querying Jupiter's quote API (`USDC -> Token`) and comparing execution price and route impact against CoinGecko spot price inside `SwapSimulatorCard.tsx`.
- **2026-12-02 (`ccc2165`) — Fake / Copycat Token Detector:**
  - Sorted search results by pool liquidity (`Top Liquidity` badge) and flagged ticker impersonators against canonical Solana mints and 3x+ deeper-liquidity peers.
- **2026-12-02 (`59037c3`) — 7-Day Pool OHLCV Trend Sparkline:**
  - Added CoinGecko pool OHLCV fetching (`/pools/{pool_address}/ohlcv/hour`) and SVG area sparkline (`components/PriceTrendChart.tsx`) with 7d high/low and drawdown summary.
- **2026-12-03 (`5c28569` + latest) — Interactive Blink Preview, Beginner UI Polish & Unit Tests:**
  - Added `BlinkPreviewModal.tsx` (live Action preview + `POST` tester + `dial.to` copy) and 1-click X verdict sharing.
  - Added the 3-second beginner Yes/No strip, `/api/explain` grounded briefing endpoint, and `node:test` unit suite (`tests/risk-engine.test.ts`).
- **2026-12-06 — Evidence-Backed Scoring, Token-2022 Security & Canonical Mint Verification:**
  - Added Solana RPC `getAccountInfo` (`jsonParsed`) inspection (`lib/solana-rpc.ts`) for authoritative on-chain mint/freeze authorities and Token-2022 extension analysis (`permanentDelegate`, `transferFeeConfig`, `transferHook`, `defaultAccountState`, `nonTransferable`).
  - Added transparent `+/- pts` signal badges, `confidenceScore` (%), explicit `missingChecks` reporting, and `checkedAt` timestamps.
  - Added canonical mint verification via Jupiter Tokens API v2 (`lib/jupiter.ts`) to flag unverified ticker impersonators.
  - Added unsigned swap transaction inspection & Solana RPC `simulateTransaction` (`app/api/simulate-swap/route.ts`) inside `SwapSimulatorCard.tsx`.
- **2026-12-11 — Dark and Light mode:**
  - Added dark and light mode toggle across all pages.  

---

## Key Features

- **Plain-English Safety Verdict (0–100) & Evidence-Backed Scoring:** Evaluates mint/freeze authorities, DEX pool liquidity & age, top-10 holder concentration, recent buy/sell flow, and CoinGecko GT score with `+/- pts` badges, **Confidence %**, explicit **Missing Checks**, and **Last Checked** timestamp.
- **Token-2022 Security Analysis:** Inspects Solana mint accounts via JSON-RPC (`getAccountInfo`) to detect and explain `permanentDelegate`, `transferFeeConfig`, `transferHook`, `defaultAccountState`, and `nonTransferable` extensions.
- **3-Second Beginner Strip & Grounded Briefing:** Answers *"Can creator print more?"*, *"Can creator freeze wallet?"*, and *"Canonical mint?"* at a glance, plus an expandable 3-bullet beginner briefing (`/api/explain`).
- **Live Jupiter Quote Guard & Unsigned Swap Tx Simulation:** Compares live `USDC -> Token` Jupiter quotes against CoinGecko spot prices, decodes unsigned `VersionedTransaction` programs, and runs Solana RPC `simulateTransaction` (`/api/simulate-swap`).
- **Personal Risk Profile, Portfolio Exposure Engine & Pre-Swap Decision (`PROCEED` / `REVIEW` / `STOP`):** Lets users set custom trading/exposure limits, computes accurate post-swap portfolio exposure, tracks aggregate high-risk/thin-liquidity exposure and portfolio concentration, flags stale or unpriced holdings, and combines all checks into an actionable decision.
- **Canonical Mint & Copycat Detector:** Verifies exact mints via Jupiter Tokens API v2 (`lib/jupiter.ts`) and flags impersonators sharing popular Solana tickers or competing against deeper-liquidity peers.
- **7-Day Pool OHLCV Trend Sparkline:** Summarizes 7-day price movement, highs/lows, and post-spike pullbacks from CoinGecko pool OHLCV candles.
- **Solana Wallet Audit (`/wallet`):** Connects Phantom, Solflare, or Backpack (or scans any pasted Solana address) to audit SPL and Token-2022 holdings.
- **Interactive Solana Blinks (`/api/actions/check`):** Generates shareable Solana Actions / Blinks with an in-app preview modal and 1-click X sharing.
- **Confidence Score:** Shows how complete and reliable the data behind each token safety assessment is.
- **Missing Checks:** Identifies unavailable security data so users know which checks could not be completed.
- **Token-2022 Extension Analysis:** Detects extensions such as Permanent Delegate, Transfer Fees, Transfer Hooks and Non-Transferable restrictions.
- **Canonical Mint Verification:** Uses Jupiter Tokens API v2 to identify potential fake or impersonating tokens through mint-address verification.
- **Transaction Simulation:** Inspects unsigned Jupiter swap transactions and simulates execution through Solana RPC before wallet approval.
- **Dark and Light mode:** Added dark and light mode toggle across all pages. 

---

## How CoinGecko API is Used

SolCheck queries CoinGecko's Onchain API (`network=solana`) from Next.js server-side Route Handlers (`lib/coingecko.ts`) using `https://pro-api.coingecko.com/api/v3` (`x-cg-pro-api-key`) on Analyst/Pro plans (or `api.coingecko.com/api/v3` on Demo) with 60-second caching so API keys are never exposed to the browser:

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

1. **On-Chain Mint & Token-2022 Security Verification (`lib/solana-rpc.ts`):** Calls Solana JSON-RPC `getAccountInfo` (`jsonParsed`) on mainnet mints to independently verify `mintAuthority` / `freezeAuthority`, distinguish SPL Token vs. Token-2022 programs, and analyze Token-2022 extensions (`permanentDelegate`, `transferFeeConfig`, `transferHook`, `defaultAccountState`, `nonTransferable`).
2. **Unsigned Swap Transaction Inspection & Simulation (`app/api/simulate-swap/route.ts`):** Builds unsigned Jupiter `VersionedTransaction` swaps, decodes invoked Solana programs (`Jupiter v6`, `ComputeBudget`, `SPL Token`, `Token-2022`, `Raydium`, `Orca`, `Meteora`), and runs Solana RPC `simulateTransaction` (`sigVerify: false`) without broadcasting.
3. **Canonical Mint & Quote Verification (`lib/jupiter.ts` & `app/api/quote/route.ts`):** Queries Jupiter Tokens API v2 to verify canonical mints and catch impersonators, and compares live `USDC -> Token` swap quotes against CoinGecko spot prices.
4. **Wallet Scanner & Portfolio Exposure (`lib/solana-rpc.ts`, `app/wallet/page.tsx`, `components/PreSwapGuardPanel.tsx`):** Connects to Phantom, Solflare, or Backpack (or scans any pasted Solana address) via `getBalance` and `getParsedTokenAccountsByOwner` (SPL + Token-2022) to audit holdings and compute projected portfolio exposure before swapping.
5. **Solana Actions / Blinks (`app/api/actions/check/route.ts` & `app/actions.json/route.ts`):** Exposes a spec-compliant Solana Action endpoint with an interactive Blink preview modal.

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and add your CoinGecko Analyst API key:

```bash
cp .env.example .env.local
```

```env
COINGECKO_API_KEY=your_coingecko_api_key_here
COINGECKO_API_PLAN=analyst
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_APP_URL=http://localhost:3000
OPENAI_API_KEY=
```

> Never commit `.env.local` or real API keys to Git.

### 3. Run Tests & Development Server

```bash
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Attribution

Market & on-chain DEX data **Powered by [CoinGecko API](https://www.coingecko.com/en/api)**.
