import { type NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddressFormat } from "@/lib/client-utils";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const JUPITER_QUOTE_URL = "https://lite-api.jup.ag/swap/v1/quote";
const JUPITER_SWAP_URL = "https://lite-api.jup.ag/swap/v1/swap";
const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
// Public dry-run reference wallet used when user has not connected their own wallet
const DRY_RUN_WALLET = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const KNOWN_PROGRAMS: Record<string, string> = {
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: "Jupiter Aggregator v6",
  ComputeBudget111111111111111111111111111111: "Compute Budget",
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: "SPL Token Program",
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: "Token-2022 Program",
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: "Associated Token Program",
  "11111111111111111111111111111111": "System Program",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium Liquidity Pool V4",
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: "Raydium CLMM",
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca Whirlpool",
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: "Meteora DLMM",
};

function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const digits = [0];
  for (let i = 0; i < bytes.length; i += 1) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j += 1) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i += 1) {
    out += "1";
  }
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    out += BASE58_ALPHABET[digits[i]];
  }
  return out;
}

function readCompactU16(buf: Uint8Array, offset: number): [number, number] {
  let value = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length) {
    const byte = buf[pos];
    pos += 1;
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) break;
    shift += 7;
  }
  return [value, pos];
}

function inspectUnsignedTransaction(base64Tx: string): {
  version: "v0" | "legacy";
  signatureCount: number;
  requiredSignatures: number;
  staticAccountCount: number;
  instructionCount: number;
  lookupTableCount: number;
  programs: Array<{ id: string; label: string }>;
} {
  const raw = Uint8Array.from(Buffer.from(base64Tx, "base64"));
  const [signatureCount, afterSigs] = readCompactU16(raw, 0);
  let pos = afterSigs + signatureCount * 64;

  let version: "v0" | "legacy" = "legacy";
  if (pos < raw.length && (raw[pos] & 0x80) !== 0) {
    version = "v0";
    pos += 1;
  }

  const requiredSignatures = raw[pos] ?? 0;
  pos += 3; // header: numRequiredSignatures, numReadonlySignedAccounts, numReadonlyUnsignedAccounts

  const [staticAccountCount, afterKeysLen] = readCompactU16(raw, pos);
  pos = afterKeysLen;

  const accountKeys: string[] = [];
  for (let i = 0; i < staticAccountCount && pos + 32 <= raw.length; i += 1) {
    accountKeys.push(encodeBase58(raw.subarray(pos, pos + 32)));
    pos += 32;
  }

  pos += 32; // recentBlockhash

  const [instructionCount, afterIxLen] = readCompactU16(raw, pos);
  pos = afterIxLen;

  const programIds = new Set<string>();
  for (let i = 0; i < instructionCount && pos < raw.length; i += 1) {
    const programIdIndex = raw[pos];
    pos += 1;
    if (programIdIndex < accountKeys.length) {
      programIds.add(accountKeys[programIdIndex]);
    }
    const [accLen, afterAccLen] = readCompactU16(raw, pos);
    pos = afterAccLen + accLen;
    const [dataLen, afterDataLen] = readCompactU16(raw, pos);
    pos = afterDataLen + dataLen;
  }

  let lookupTableCount = 0;
  if (version === "v0" && pos < raw.length) {
    const [lutCount] = readCompactU16(raw, pos);
    lookupTableCount = lutCount;
  }

  const programs = Array.from(programIds).map((id) => ({
    id,
    label: KNOWN_PROGRAMS[id] ?? `${id.slice(0, 5)}...${id.slice(-4)}`,
  }));

  return {
    version,
    signatureCount,
    requiredSignatures,
    staticAccountCount,
    instructionCount,
    lookupTableCount,
    programs,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      outputMint?: string;
      usdAmount?: number;
      userPublicKey?: string;
    };

    const outputMint = (body.outputMint ?? "").trim();
    const usdAmount = Number(body.usdAmount ?? 0);
    const userPublicKey = (body.userPublicKey ?? "").trim();

    if (!isValidSolanaAddressFormat(outputMint)) {
      return NextResponse.json(
        { error: "Invalid Solana output mint address." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
      return NextResponse.json(
        { error: "usdAmount must be greater than 0." },
        { status: 400 }
      );
    }

    if (outputMint === USDC_MINT) {
      return NextResponse.json(
        { error: "Cannot simulate USDC -> USDC swap." },
        { status: 400 }
      );
    }

    const usdcAtomic = Math.max(1, Math.round(Math.min(usdAmount, 1_000_000) * 1_000_000));
    const quoteRes = await fetch(
      `${JUPITER_QUOTE_URL}?inputMint=${USDC_MINT}&outputMint=${encodeURIComponent(outputMint)}&amount=${usdcAtomic}&slippageBps=50`,
      { headers: { accept: "application/json" }, cache: "no-store" }
    );

    if (!quoteRes.ok) {
      return NextResponse.json(
        { error: "No Jupiter swap route available to build transaction." },
        { status: 422 }
      );
    }

    const quoteResponse = await quoteRes.json();
    const payerKey = isValidSolanaAddressFormat(userPublicKey)
      ? userPublicKey
      : DRY_RUN_WALLET;

    const swapRes = await fetch(JUPITER_SWAP_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey: payerKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
      }),
      cache: "no-store",
    });

    if (!swapRes.ok) {
      return NextResponse.json(
        { error: "Jupiter failed to construct unsigned swap transaction." },
        { status: 502 }
      );
    }

    const swapData = (await swapRes.json()) as { swapTransaction?: string };
    if (!swapData.swapTransaction) {
      return NextResponse.json(
        { error: "Empty swapTransaction returned by Jupiter." },
        { status: 502 }
      );
    }

    const inspection = inspectUnsignedTransaction(swapData.swapTransaction);

    // Run live Solana RPC simulateTransaction (sigVerify: false, replaceRecentBlockhash: true)
    let simulationStatus: "passed" | "failed" | "rpc_unavailable" =
      "rpc_unavailable";
    let simulationError: string | null = null;
    let unitsConsumed: number | null = null;
    let logs: string[] = [];

    try {
      const rpcEndpoint =
        process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC;
      const simRes = await fetch(rpcEndpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "simulateTransaction",
          params: [
            swapData.swapTransaction,
            {
              encoding: "base64",
              sigVerify: false,
              replaceRecentBlockhash: true,
            },
          ],
        }),
        cache: "no-store",
      });

      if (simRes.ok) {
        const simJson = (await simRes.json()) as {
          result?: {
            value?: {
              err?: unknown;
              logs?: string[];
              unitsConsumed?: number;
            };
          };
        };
        const val = simJson.result?.value;
        if (val) {
          unitsConsumed =
            typeof val.unitsConsumed === "number" ? val.unitsConsumed : null;
          logs = Array.isArray(val.logs) ? val.logs.slice(0, 10) : [];
          if (val.err === null || val.err === undefined) {
            simulationStatus = "passed";
          } else {
            simulationStatus = "failed";
            simulationError =
              typeof val.err === "string" ? val.err : JSON.stringify(val.err);
          }
        }
      }
    } catch {
      simulationStatus = "rpc_unavailable";
    }

    return NextResponse.json(
      {
        usedDryRunWallet: payerKey === DRY_RUN_WALLET,
        payerWallet: payerKey,
        inspection,
        simulation: {
          status: simulationStatus,
          error: simulationError,
          unitsConsumed,
          logs,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to simulate swap transaction.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
