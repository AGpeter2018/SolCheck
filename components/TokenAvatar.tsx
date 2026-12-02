"use client";

import { useState } from "react";

interface TokenAvatarProps {
  src: string | null | undefined;
  symbol: string;
  size?: "sm" | "md" | "lg";
}

export function TokenAvatar({ src, symbol, size = "md" }: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
        ? "h-14 w-14 text-lg"
        : "h-10 w-10 text-sm";

  if (!src || failed) {
    return (
      <div
        className={`${dims} shrink-0 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-white font-bold flex items-center justify-center shadow-sm`}
      >
        {symbol.slice(0, 3).toUpperCase()}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={symbol}
      onError={() => setFailed(true)}
      className={`${dims} shrink-0 rounded-full object-cover border border-slate-200 bg-white shadow-sm`}
    />
  );
}
