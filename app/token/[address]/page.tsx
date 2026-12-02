import { Suspense } from "react";
import { SolCheckApp } from "@/components/SolCheckApp";

async function TokenRouteContent({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  return <SolCheckApp initialTokenAddress={decodeURIComponent(address)} />;
}

export default function TokenReportPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading Solana token safety report...
        </div>
      }
    >
      <TokenRouteContent params={params} />
    </Suspense>
  );
}
