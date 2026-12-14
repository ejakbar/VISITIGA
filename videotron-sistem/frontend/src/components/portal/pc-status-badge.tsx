"use client";

import { useEffect, useState } from "react";
import type { VideotronSiteDto } from "@/lib/portal-api";

export const PC_ONLINE_THRESHOLD_MS = 90_000;

export type PcLiveStatus = "ONLINE" | "OFFLINE" | "WAITING";

export function useNowTick(intervalMs = 15_000): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return nowMs;
}

export function computePcLiveStatus(
  site: Pick<VideotronSiteDto, "lastHeartbeatAt" | "lastPingAt">,
  nowMs: number,
): PcLiveStatus {
  const rawPing = site.lastHeartbeatAt ?? site.lastPingAt;
  if (!rawPing) return "WAITING";
  const parsedMs = new Date(rawPing).getTime();
  if (Number.isNaN(parsedMs)) return "WAITING";
  return nowMs - parsedMs <= PC_ONLINE_THRESHOLD_MS ? "ONLINE" : "OFFLINE";
}

export function formatHeartbeatAge(
  site: Pick<VideotronSiteDto, "lastHeartbeatAt" | "lastPingAt">,
  nowMs: number,
): string {
  const rawPing = site.lastHeartbeatAt ?? site.lastPingAt;
  if (!rawPing) return "Menunggu agent PC";
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(rawPing).getTime()) / 1000));
  if (diffSec < 15) return "Baru saja";
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  return new Date(rawPing).toLocaleString("id-ID");
}

export function PcStatusBadge({
  site,
  nowMs,
  compact = false,
}: {
  site: Pick<VideotronSiteDto, "lastHeartbeatAt" | "lastPingAt">;
  nowMs: number;
  compact?: boolean;
}) {
  const state = computePcLiveStatus(site, nowMs);

  if (state === "ONLINE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
        <span>{compact ? "ONLINE" : "PC ONLINE"}</span>
      </span>
    );
  }

  if (state === "OFFLINE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        <span>{compact ? "OFFLINE" : "PC OFFLINE"}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      <span>{compact ? "WAITING" : "BELUM ADA AGENT"}</span>
    </span>
  );
}
