# SolCheck — Pre-Swap Solana Token Safety Guard

**SolCheck** is a consumer-friendly Solana token safety and liquidity checker built for the **Long Tail Hackathon (Consumer Apps Track)** by **CoinGecko API & Superteam**.

Instead of overwhelming everyday users with 10-tab trading terminals, SolCheck translates raw Solana on-chain metrics into a **0–100 Safety Score**, a **SAFE / CAUTION / HIGH RISK** verdict, plain-English explanations, and a pre-swap slippage simulator.

---

## How CoinGecko API is Used

SolCheck queries CoinGecko's Onchain API (`network=solana`) from Next.js server-side Route Handlers (`lib/coingecko.ts`) with response caching so API keys are never exposed to the browser:

- `GET /onchain/search/pools?network=solana` — Instant token search by symbol or name.
- `GET /onchain/networks/solana/tokens/{address}` — Live token USD price, FDV, market cap, 24h volume, and aggregated liquidity reserve.
- `GET /onchain/networks/solana/tokens/{address}/info` — Contract authority metadata (`mint_authority`, `freeze_authority`), GeckoTerminal score (`gt_score`), holder distribution brackets, and verified project links.
- `GET /onchain/networks/solana/tokens/{address}/pools` — Top DEX liquidity pools (Raydium, Orca, Meteora), pool age, and 24h transaction counts.
- `GET /onchain/networks/solana/tokens/{address}/top_holders` — Top holder ownership percentages to detect insider/whale concentration.
- `GET /onchain/networks/solana/tokens/{address}/trades` — Recent on-chain swaps to measure live buy vs. sell pressure.
- `GET /onchain/networks/solana/tokens/multi/{addresses}` — Batch pricing and liquidity enrichment for scanned Solana wallets.

All market and on-chain data displayed in the app is attributed to **CoinGecko API** (`https://www.coingecko.com/en/api`).

---

## How Solana is Used

1. **Solana On-Chain Token & Pool Analysis:** Evaluates SPL and Token-2022 mints on Solana mainnet, checking mint/freeze authority flags, pool creation age, DEX reserve depth, and constant-product swap impact.
2. **Wallet Scanner (`lib/solana-rpc.ts` & `components/WalletScannerPanel.tsx`):** Connects to Phantom or Solflare browser wallets (or scans any pasted Solana public address) via Solana JSON-RPC (`getBalance` and `getParsedTokenAccountsByOwner` for SPL + Token-2022 programs) to audit holdings in one click.
3. **Solana Actions / Blinks (`app/api/actions/check/route.ts` & `app/actions.json/route.ts`):** Exposes a spec-compliant Solana Action endpoint so any SolCheck token check can be shared as an interactive Blink.

---

## Local Setup

### 1. Clone & Install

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
