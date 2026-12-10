import Link from "next/link";
import { ShieldCheck, Wallet } from "@/components/Icons";
import { ThemeToggle } from "./ThemeToggle";

interface NavbarProps {
  active?: "checker" | "wallet";
}

export function Navbar({ active = "checker" }: NavbarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="flex items-center min-w-0">
            <span className="hidden md:inline-block text-sm sm:text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              SolCheck
            </span>
            <span className="hidden md:inline-block ml-2 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 whitespace-nowrap">
              Solana Token Guard
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Link
            href="/"
            className={`inline-flex items-center justify-center whitespace-nowrap rounded-xl border px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-semibold transition-colors ${
              active === "checker"
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-transparent text-slate-600 hover:bg-slate-100"
            }`}
          >
            Token Checker
          </Link>
          <Link
            href="/wallet"
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-semibold transition-colors ${
              active === "wallet"
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Wallet className="h-3.5 w-3.5 shrink-0 hidden min-[370px]:block" />
            <span>Wallet Audit</span>
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
