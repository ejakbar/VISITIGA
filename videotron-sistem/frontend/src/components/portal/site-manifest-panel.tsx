"use client";

import { useState } from "react";
import { Box, ChevronDown, ChevronRight, Layers, MapPin, Package } from "lucide-react";
import { usePortalContext } from "@/components/portal/portal-shell";
import type { SiteProjectManifestDto } from "@/lib/portal-api";

const UNIT_TYPE_BADGE: Record<string, string> = {
  HARDCASE: "bg-[#141c27] text-white",
  CABINET: "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70",
  MODULE: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
  PROCESSOR: "bg-purple-50 text-purple-700 ring-1 ring-purple-200/70",
  CABLE: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
  OTHER: "bg-slate-100 text-slate-700",
};

export function SiteManifestPanel({
  manifest,
  compact = false,
}: {
  manifest?: SiteProjectManifestDto;
  compact?: boolean;
}) {
  const { getBranchLabel } = usePortalContext();
  const [expandedHardcases, setExpandedHardcases] = useState<
    Record<string, boolean>
  >({});

  const toggleHardcase = (id: string) => {
    setExpandedHardcases((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!manifest || manifest.totalUnits === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-[#fafbfd] px-3.5 py-4 text-center text-xs text-slate-500">
        Belum ada perangkat/Hardcase yang tercatat terpasang di titik project ini.
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      {/* Ringkasan Multi-Gudang */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f8f9ff] px-3 py-2 ring-1 ring-slate-900/[0.05]">
        <div className="flex items-center gap-1.5 font-bold text-[#141c27]">
          <Package className="h-3.5 w-3.5 text-[#f25f22]" />
          <span>{manifest.totalUnits} Unit Terpasang</span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {manifest.sourceBranches.map((branch) => (
            <span
              key={branch}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#141c27] ring-1 ring-slate-200"
            >
              <MapPin className="h-2.5 w-2.5 text-[#f25f22]" />
              <span>Gudang {getBranchLabel(branch)}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Daftar Hardcase & Isi Kabinet */}
      {manifest.hardcases.length > 0 && (
        <div className="space-y-2">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Hardcase &amp; Kabinet ({manifest.hardcases.length})
          </p>
          {manifest.hardcases.map((hc) => {
            const isOpen =
              expandedHardcases[hc.id] !== undefined
                ? expandedHardcases[hc.id]
                : !compact;
            const slotCap = hc.unit.capacity ?? 6;

            return (
              <div
                key={hc.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggleHardcase(hc.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      )}
                      <span className="rounded bg-[#141c27] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white">
                        HARDCASE ({hc.packedCabinets.length}/{slotCap})
                      </span>
                      <span className="rounded bg-[#fff4ef] px-1.5 py-0.5 text-[9.5px] font-bold text-[#f25f22]">
                        {getBranchLabel(hc.sourceBranch)}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-bold text-[#141c27]">
                      {hc.unit.name}
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-500">
                      {hc.unit.barcodeUid}
                      {hc.unit.serialNumber ? ` · SN: ${hc.unit.serialNumber}` : ""}
                    </p>
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-2">
                    {hc.packedCabinets.length === 0 ? (
                      <p className="text-[11px] italic text-slate-400">
                        Hardcase kosong (tidak ada kabinet tercatat di dalamnya).
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {hc.packedCabinets.map((cab, idx) => (
                          <div
                            key={cab.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-slate-200/70"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#141c27]">
                                <span className="mr-1.5 font-mono text-[10px] text-slate-400">
                                  #{idx + 1}
                                </span>
                                {cab.unit.name}
                              </p>
                              <p className="font-mono text-[10px] text-slate-500">
                                {cab.unit.barcodeUid}
                                {cab.unit.serialNumber
                                  ? ` · SN: ${cab.unit.serialNumber}`
                                  : ""}
                              </p>
                            </div>
                            <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-blue-700">
                              CABINET
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Perangkat Terpisah (Module / Processor / Kabel / Kabinet Mandiri) */}
      {manifest.standaloneUnits.length > 0 && (
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Unit Perangkat Lainnya ({manifest.standaloneUnits.length})
          </p>
          <div className="space-y-1.5">
            {manifest.standaloneUnits.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                        UNIT_TYPE_BADGE[entry.unit.unitType] ??
                        UNIT_TYPE_BADGE.OTHER
                      }`}
                    >
                      {entry.unit.unitType}
                    </span>
                    <span className="rounded bg-[#fff4ef] px-1.5 py-0.5 text-[9.5px] font-bold text-[#f25f22]">
                      Gudang {getBranchLabel(entry.sourceBranch)}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-bold text-[#141c27]">
                    {entry.unit.name}
                  </p>
                  <p className="font-mono text-[10.5px] text-slate-500">
                    {entry.unit.barcodeUid}
                    {entry.unit.serialNumber
                      ? ` · SN: ${entry.unit.serialNumber}`
                      : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right text-[10px] text-slate-400">
                  <Layers className="ml-auto h-3.5 w-3.5 text-slate-300" />
                  <p>{new Date(entry.checkoutAt).toLocaleDateString("id-ID")}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!compact && (
        <div className="flex items-center gap-1.5 pt-1 text-[10.5px] text-slate-500">
          <Box className="h-3.5 w-3.5 text-slate-400" />
          <span>
            Status otomatis diperbarui saat Gudang memindai Outbound / Return unit.
          </span>
        </div>
      )}
    </div>
  );
}
