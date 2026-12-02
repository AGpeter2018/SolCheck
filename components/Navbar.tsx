import Link from "next/link";
import { ShieldCheck, Wallet } from "@/components/Icons";

interface NavbarProps {
  active?: "checker" | "wallet";
}

export function Navbar({ active = "checker" }: NavbarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              SolCheck
            </span>
            <span className="hidden sm:inline-block ml-2 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              Solana Token Guard
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2">
          <Link
            href="/"
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              active === "checker"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Token Checker
          </Link>
          <Link
            href="/wallet"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              active === "wallet"
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>Wallet Audit</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
