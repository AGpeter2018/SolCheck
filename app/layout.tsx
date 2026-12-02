import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SolCheck — Pre-Swap Solana Token Safety Guard",
  description:
    "Check any Solana token before you swap. Plain-English risk scores, liquidity depth, creator authority checks, and holder concentration powered by CoinGecko API.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f8fafc] text-slate-900 selection:bg-emerald-100 selection:text-emerald-950">
        {children}
      </body>
    </html>
  );
}
