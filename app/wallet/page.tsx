import { Navbar } from "@/components/Navbar";
import { WalletScannerPanel } from "@/components/WalletScannerPanel";

export default function WalletPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar active="wallet" />
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Solana Wallet Audit
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Connect Phantom, Solflare, or Backpack — or paste any Solana public wallet address — to inspect SPL & Token-2022 balances and run safety checks on your holdings.
          </p>
        </div>

        <WalletScannerPanel />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 mt-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>SolCheck • Solana Wallet Audit</span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-emerald-700 hover:underline"
          >
            Powered by CoinGecko API
          </a>
        </div>
      </footer>
    </div>
  );
}
