"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Barcode,
  Box,
  CheckCircle2,
  MapPin,
  PackageCheck,
  Plus,
  ScanLine,
  Trash2,
  Unlink,
} from "lucide-react";
import { CameraBarcodeScanner } from "@/components/portal/camera-barcode-scanner";
import { usePortalContext } from "@/components/portal/portal-shell";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  fetchNocSites,
  fetchSerializedUnits,
  fetchUnitByBarcode,
  outboundScanUnitsToSite,
  packHardcaseCabinets,
  returnScanUnitsFromSite,
  unpackHardcaseCabinet,
  type InventoryUnitDto,
  type VideotronSiteDto,
} from "@/lib/portal-api";

type ScannerMode = "pack" | "outbound" | "return";

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";
const inputClass =
  "h-9 w-full rounded-lg bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-[#555d68]/65 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors";

export function WarehouseScannerView() {
  const { user, getBranchLabel, lastEvent } = usePortalContext();
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  const [mode, setMode] = useState<ScannerMode>("pack");
  const [units, setUnits] = useState<InventoryUnitDto[]>([]);
  const [sites, setSites] = useState<VideotronSiteDto[]>([]);
  const [manualCode, setManualCode] = useState("");

  // Packing Hardcase state
  const [packTarget, setPackTarget] = useState<"hardcase" | "cabinet">(
    "hardcase",
  );
  const [selectedHardcase, setSelectedHardcase] =
    useState<InventoryUnitDto | null>(null);
  const [cabinetQueue, setCabinetQueue] = useState<InventoryUnitDto[]>([]);

  // Outbound state
  const [targetSiteId, setTargetSiteId] = useState("");
  const [outboundQueue, setOutboundQueue] = useState<InventoryUnitDto[]>([]);
  const [outboundNote, setOutboundNote] = useState("");

  // Return state
  const [returnQueue, setReturnQueue] = useState<InventoryUnitDto[]>([]);
  const [returnCondition, setReturnCondition] = useState<
    "AVAILABLE" | "MAINTENANCE" | "DAMAGED"
  >("AVAILABLE");
  const [returnNote, setReturnNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scanInFlightRef = useRef<Set<string>>(new Set());
  const lastManualScanRef = useRef<{ code: string; at: number } | null>(null);

  const fetchContextData = useCallback(async () => {
    const [unitList, siteList] = await Promise.all([
      fetchSerializedUnits({
        branch: isSuperAdmin ? "ALL" : user.branch,
      }),
      fetchNocSites(),
    ]);
    return { unitList, siteList };
  }, [isSuperAdmin, user.branch]);

  const applyContextData = useCallback(
    (unitList: InventoryUnitDto[], siteList: VideotronSiteDto[]) => {
      setUnits(unitList);
      setSites(siteList);
      setTargetSiteId((prev) =>
        siteList.some((s) => s.id === prev) ? prev : (siteList[0]?.id ?? ""),
      );
      setSelectedHardcase((prev) =>
        prev ? (unitList.find((u) => u.id === prev.id) ?? prev) : null,
      );
    },
    [],
  );

  const loadContext = useCallback(async () => {
    try {
      const { unitList, siteList } = await fetchContextData();
      applyContextData(unitList, siteList);
    } catch {
      // Initial context fallback
    }
  }, [fetchContextData, applyContextData]);

  useEffect(() => {
    let active = true;
    void fetchContextData()
      .then(({ unitList, siteList }) => {
        if (active) applyContextData(unitList, siteList);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fetchContextData, applyContextData]);

  useEffect(() => {
    if (!lastEvent) return;
    let active = true;
    void fetchContextData()
      .then(({ unitList, siteList }) => {
        if (active) applyContextData(unitList, siteList);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [lastEvent, fetchContextData, applyContextData]);

  const ownUnits = useMemo(
    () =>
      isSuperAdmin
        ? units
        : units.filter((u) => u.branch === user.branch),
    [units, isSuperAdmin, user.branch],
  );

  const handleScannedBarcode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;

      // Cegah double scan asinkron & ketukan ganda beruntun pada barcode yang sama
      if (scanInFlightRef.current.has(code)) {
        return;
      }
      const now = Date.now();
      if (
        lastManualScanRef.current &&
        lastManualScanRef.current.code === code &&
        now - lastManualScanRef.current.at < 1500
      ) {
        return;
      }
      lastManualScanRef.current = { code, at: now };

      // Validasi lokal sebelum hit API agar barcode yang sudah discan hanya masuk 1x
      if (mode === "pack") {
        if (selectedHardcase?.barcodeUid === code) {
          setError(null);
          setFeedback(`Hardcase "${code}" sudah terpilih (hanya perlu 1x scan).`);
          return;
        }
        if (selectedHardcase?.childCabinets?.some((c) => c.barcodeUid === code)) {
          setFeedback(null);
          setError(`Kabinet "${code}" sudah terpacking di Hardcase ${selectedHardcase.barcodeUid}.`);
          return;
        }
        if (cabinetQueue.some((c) => c.barcodeUid === code)) {
          setError(null);
          setFeedback(`Kabinet "${code}" sudah ada di antrean (hanya 1x scan).`);
          return;
        }
      } else if (mode === "outbound") {
        if (outboundQueue.some((u) => u.barcodeUid === code)) {
          setError(null);
          setFeedback(`Unit "${code}" sudah ada di daftar outbound (hanya 1x scan).`);
          return;
        }
        if (
          outboundQueue.some((u) =>
            u.childCabinets?.some((cab) => cab.barcodeUid === code),
          )
        ) {
          setFeedback(null);
          setError(`Kabinet "${code}" sudah otomatis terangkut di dalam Hardcase pada daftar outbound.`);
          return;
        }
      } else if (mode === "return") {
        if (returnQueue.some((u) => u.barcodeUid === code)) {
          setError(null);
          setFeedback(`Unit "${code}" sudah ada di daftar kembali (hanya 1x scan).`);
          return;
        }
        if (
          returnQueue.some((u) =>
            u.childCabinets?.some((cab) => cab.barcodeUid === code),
          )
        ) {
          setFeedback(null);
          setError(`Kabinet "${code}" sudah otomatis ikut di dalam Hardcase pada daftar kembali.`);
          return;
        }
      }

      scanInFlightRef.current.add(code);
      setError(null);
      setFeedback(null);

      try {
        const unit = await fetchUnitByBarcode(code);

        if (!isSuperAdmin && unit.branch !== user.branch) {
          setError(
            `Akses Ditolak: Unit "${unit.barcodeUid}" milik Gudang ${getBranchLabel(unit.branch)}. Akun Anda hanya dapat memindai unit Gudang ${getBranchLabel(user.branch)}.`,
          );
          return;
        }

        if (mode === "pack") {
          if (packTarget === "hardcase" || unit.unitType === "HARDCASE") {
            if (unit.unitType !== "HARDCASE") {
              setError(
                `Unit "${unit.barcodeUid}" bertipe ${unit.unitType} (bukan HARDCASE). Mode "1. Packing Hardcase" membutuhkan barcode HARDCASE dahulu — untuk memindai unit ini langsung ke project, pilih tab "2. Scan Keluar Project" atau "3. Scan Kembali Project".`,
              );
              return;
            }
            if (unit.status !== "AVAILABLE") {
              setError(
                `Hardcase "${unit.barcodeUid}" berstatus ${unit.status}, tidak dapat dipacking.`,
              );
              return;
            }
            setSelectedHardcase(unit);
            setPackTarget("cabinet");
            setFeedback(
              `Hardcase "${unit.barcodeUid}" terpilih (${unit.childCount}/${unit.capacity ?? 6} slot). Silakan pindai Kabinet.`,
            );
            return;
          }

          if (!selectedHardcase) {
            setError("Pindai barcode HARDCASE terlebih dahulu sebelum kabinet.");
            return;
          }
          if (unit.unitType !== "CABINET") {
            setError(
              `Unit "${unit.barcodeUid}" bertipe ${unit.unitType}; hanya CABINET yang dapat dimasukkan ke Hardcase. Untuk memindai ${unit.unitType}, gunakan tab "2. Scan Keluar Project" atau "3. Scan Kembali Project".`,
            );
            return;
          }
          if (unit.status !== "AVAILABLE") {
            setError(`Kabinet "${unit.barcodeUid}" berstatus ${unit.status}.`);
            return;
          }
          if (unit.parentHardcaseId) {
            setError(
              `Kabinet "${unit.barcodeUid}" sudah terpacking di Hardcase ${unit.parentHardcase?.barcodeUid ?? "lain"}.`,
            );
            return;
          }
          if (cabinetQueue.some((c) => c.id === unit.id)) {
            setFeedback(`Kabinet "${unit.barcodeUid}" sudah ada di antrean.`);
            return;
          }
          const maxCap = selectedHardcase.capacity ?? 6;
          if (selectedHardcase.childCount + cabinetQueue.length >= maxCap) {
            setError(
              `Slot Hardcase ${selectedHardcase.barcodeUid} sudah penuh (${maxCap}/${maxCap}).`,
            );
            return;
          }
          setCabinetQueue((prev) => [...prev, unit]);
          setFeedback(`Kabinet "${unit.barcodeUid}" ditambahkan ke antrean packing.`);
          return;
        }

        if (mode === "outbound") {
          if (unit.status !== "AVAILABLE") {
            setError(
              `Unit "${unit.barcodeUid}" berstatus ${unit.status}, hanya unit AVAILABLE yang bisa dikirim ke project.`,
            );
            return;
          }
          if (outboundQueue.some((u) => u.id === unit.id)) {
            setFeedback(`Unit "${unit.barcodeUid}" sudah ada dalam daftar outbound.`);
            return;
          }
          setOutboundQueue((prev) => [...prev, unit]);
          setFeedback(
            unit.unitType === "HARDCASE"
              ? `Hardcase "${unit.barcodeUid}" masuk daftar outbound (+${unit.childCount} kabinet di dalamnya otomatis ikut).`
              : `Unit "${unit.barcodeUid}" masuk daftar outbound.`,
          );
          return;
        }

        if (mode === "return") {
          if (unit.status !== "DEPLOYED") {
            setError(
              `Unit "${unit.barcodeUid}" berstatus ${unit.status}, bukan DEPLOYED.`,
            );
            return;
          }
          if (returnQueue.some((u) => u.id === unit.id)) {
            setFeedback(`Unit "${unit.barcodeUid}" sudah ada di antrean pengembalian.`);
            return;
          }
          setReturnQueue((prev) => [...prev, unit]);
          setFeedback(`Unit "${unit.barcodeUid}" ditambahkan ke daftar kembali.`);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Gagal mengenali barcode "${code}".`,
        );
      } finally {
        scanInFlightRef.current.delete(code);
      }
    },
    [
      mode,
      packTarget,
      selectedHardcase,
      cabinetQueue,
      outboundQueue,
      returnQueue,
      isSuperAdmin,
      user.branch,
      getBranchLabel,
    ],
  );

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const code = manualCode.trim();
    setManualCode("");
    void handleScannedBarcode(code);
  };

  const handleSubmitPacking = async () => {
    if (!selectedHardcase || cabinetQueue.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await packHardcaseCabinets({
        hardcaseBarcode: selectedHardcase.barcodeUid,
        cabinetBarcodes: cabinetQueue.map((c) => c.barcodeUid),
      });
      setSelectedHardcase(updated);
      setCabinetQueue([]);
      setFeedback(
        `Berhasil packing ke ${updated.barcodeUid} (${updated.childCount}/${updated.capacity ?? 6} slot · ${updated.fillStatus}).`,
      );
      await loadContext();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan packing Hardcase.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnpack = async (cabinetBarcode: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await unpackHardcaseCabinet(cabinetBarcode);
      setFeedback(`Kabinet "${cabinetBarcode}" dikeluarkan dari Hardcase.`);
      await loadContext();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengeluarkan kabinet.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmOutbound = async () => {
    if (!targetSiteId || outboundQueue.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await outboundScanUnitsToSite({
        siteId: targetSiteId,
        barcodes: outboundQueue.map((u) => u.barcodeUid),
        conditionNote: outboundNote.trim() || undefined,
      });
      setOutboundQueue([]);
      setOutboundNote("");
      setFeedback(
        `Berhasil deploy ${res.deployedCount} unit ke project NOC "${res.site.name}". Stok SKU terkait & Project Manifest otomatis diperbarui.`,
      );
      await loadContext();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memproses Scan Keluar project.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReturn = async () => {
    if (returnQueue.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await returnScanUnitsFromSite({
        barcodes: returnQueue.map((u) => u.barcodeUid),
        conditionStatus: returnCondition,
        conditionNote: returnNote.trim() || undefined,
      });
      setReturnQueue([]);
      setReturnNote("");
      setFeedback(
        `Berhasil mengembalikan ${res.returnedCount} unit ke gudang dengan status ${res.conditionStatus}.`,
      );
      await loadContext();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memproses Scan Kembali unit.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const quickPickList = useMemo(() => {
    if (mode === "pack") {
      return packTarget === "hardcase"
        ? ownUnits.filter(
            (u) => u.unitType === "HARDCASE" && u.status === "AVAILABLE",
          )
        : ownUnits.filter(
            (u) =>
              u.unitType === "CABINET" &&
              u.status === "AVAILABLE" &&
              !u.parentHardcaseId,
          );
    }
    if (mode === "outbound") {
      return ownUnits.filter(
        (u) => u.status === "AVAILABLE" && !u.parentHardcaseId,
      );
    }
    return ownUnits.filter(
      (u) => u.status === "DEPLOYED" && !u.parentHardcaseId,
    );
  }, [mode, packTarget, ownUnits]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
              Packing Hardcase &amp; Scan Project
            </h1>
            {!isSuperAdmin && user.branch && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4ef] px-2.5 py-0.5 text-[11px] font-bold text-[#f25f22]">
                <MapPin className="h-3 w-3" />
                <span>Gudang {getBranchLabel(user.branch)}</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Gunakan kamera smartphone atau input barcode untuk packing Hardcase (6/12 slot), scan keluar ke titik project NOC, dan scan pengembalian.
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setMode("pack");
            setError(null);
            setFeedback(null);
          }}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            mode === "pack"
              ? "bg-[#f25f22] text-white"
              : "bg-white text-[#555d68] ring-1 ring-slate-200 hover:text-[#141c27]"
          }`}
        >
          <PackageCheck className="h-4 w-4" />
          <span>1. Packing Hardcase</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("outbound");
            setError(null);
            setFeedback(null);
          }}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            mode === "outbound"
              ? "bg-[#f25f22] text-white"
              : "bg-white text-[#555d68] ring-1 ring-slate-200 hover:text-[#141c27]"
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          <span>2. Scan Keluar Project</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("return");
            setError(null);
            setFeedback(null);
          }}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            mode === "return"
              ? "bg-[#f25f22] text-white"
              : "bg-white text-[#555d68] ring-1 ring-slate-200 hover:text-[#141c27]"
          }`}
        >
          <ArrowDownLeft className="h-4 w-4" />
          <span>3. Scan Kembali Project</span>
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Camera + Manual Input + Quick Picker */}
        <div className="space-y-4 lg:col-span-5">
          <CameraBarcodeScanner
            activeLabel={
              mode === "pack"
                ? packTarget === "hardcase"
                  ? "Mode Packing: Pindai barcode HARDCASE terlebih dahulu."
                  : `Mode Packing: Pindai barcode KABINET untuk ${selectedHardcase?.barcodeUid ?? "Hardcase"}.`
                : mode === "outbound"
                  ? "Mode Outbound: Pindai Hardcase atau unit perangkat untuk dikirim ke titik NOC."
                  : "Mode Return: Pindai Hardcase atau unit DEPLOYED yang kembali ke gudang."
            }
            onScan={(code) => void handleScannedBarcode(code)}
          />

          <div className={cardClass}>
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <label className="block text-xs font-bold text-[#141c27]">
                Input Barcode Manual / Handheld USB
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Barcode className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Contoh: YG-HC-000001"
                    className={`${inputClass} pl-8 font-mono uppercase`}
                  />
                </div>
                <VisitigaButton type="submit" size="sm">
                  <ScanLine className="h-3.5 w-3.5" />
                  <span>Pindai</span>
                </VisitigaButton>
              </div>
            </form>

            {quickPickList.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-[11px] font-bold text-[#555d68]">
                  Pilih Cepat Unit Tersedia ({quickPickList.length})
                </p>
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {quickPickList.slice(0, 25).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => void handleScannedBarcode(u.barcodeUid)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-2.5 py-2 text-left text-xs hover:bg-[#eff4ff]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#141c27]">
                          {u.name}
                        </p>
                        <p className="font-mono text-[10px] text-[#555d68]">
                          {u.barcodeUid} · {u.unitType}
                          {u.unitType === "HARDCASE"
                            ? ` (${u.childCount}/${u.capacity ?? 6})`
                            : ""}
                        </p>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[#f25f22]" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Active Workflow Workspace */}
        <div className="lg:col-span-7">
          {mode === "pack" && (
            <div className={`${cardClass} space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-[#141c27]">
                    Alur Packing Hardcase (6 / 12 Slot)
                  </h2>
                  <p className="text-[11px] text-[#555d68]">
                    Pindai 1 Hardcase lalu pindai kabinet-kabinet yang dimasukkan ke dalamnya.
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPackTarget("hardcase")}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      packTarget === "hardcase"
                        ? "bg-[#141c27] text-white"
                        : "bg-slate-100 text-[#555d68]"
                    }`}
                  >
                    Target: Hardcase
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackTarget("cabinet")}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      packTarget === "cabinet"
                        ? "bg-[#141c27] text-white"
                        : "bg-slate-100 text-[#555d68]"
                    }`}
                  >
                    Target: Kabinet
                  </button>
                </div>
              </div>

              {!selectedHardcase ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-400">
                  Belum ada Hardcase terpilih. Pindai atau pilih Hardcase di sebelah kiri.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[#f8f9ff] p-4 ring-1 ring-slate-200/80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-[10px] font-bold text-[#f25f22]">
                          {selectedHardcase.barcodeUid}
                        </p>
                        <p className="text-sm font-extrabold text-[#141c27]">
                          {selectedHardcase.name}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
                          selectedHardcase.fillStatus === "FULL"
                            ? "bg-emerald-100 text-emerald-700"
                            : selectedHardcase.fillStatus === "PARTIAL"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {selectedHardcase.fillStatus} ({selectedHardcase.childCount}/
                        {selectedHardcase.capacity ?? 6} Slot)
                      </span>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-[#f25f22] transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (selectedHardcase.childCount /
                                (selectedHardcase.capacity ?? 6)) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>

                    {selectedHardcase.childCabinets &&
                      selectedHardcase.childCabinets.length > 0 && (
                        <div className="mt-3 space-y-1.5">
                          <p className="text-[11px] font-bold text-[#555d68]">
                            Kabinet Sudah Terpacking ({selectedHardcase.childCabinets.length})
                          </p>
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {selectedHardcase.childCabinets.map((cab) => (
                              <div
                                key={cab.id}
                                className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] ring-1 ring-slate-200"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-[#141c27]">
                                    {cab.name}
                                  </p>
                                  <p className="font-mono text-[10px] text-[#555d68]">
                                    {cab.barcodeUid}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => void handleUnpack(cab.barcodeUid)}
                                  title="Keluarkan dari Hardcase"
                                  className="cursor-pointer rounded p-1 text-red-600 hover:bg-red-50"
                                >
                                  <Unlink className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Antrean Kabinet Baru */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#141c27]">
                      Antrean Kabinet Siap Dimasukkan ({cabinetQueue.length})
                    </p>
                    {cabinetQueue.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-[11px] text-slate-400">
                        Pindai barcode kabinet untuk memasukkannya ke {selectedHardcase.barcodeUid}.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {cabinetQueue.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#141c27]">
                                {c.name}
                              </p>
                              <p className="font-mono text-[10.5px] text-[#555d68]">
                                {c.barcodeUid}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setCabinetQueue((prev) =>
                                  prev.filter((item) => item.id !== c.id),
                                )
                              }
                              className="cursor-pointer text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-1">
                    <VisitigaButton
                      type="button"
                      disabled={submitting || cabinetQueue.length === 0}
                      onClick={() => void handleSubmitPacking()}
                    >
                      <PackageCheck className="h-4 w-4" />
                      <span>
                        {submitting
                          ? "Menyimpan Packing..."
                          : `Simpan Packing (${cabinetQueue.length} Kabinet)`}
                      </span>
                    </VisitigaButton>
                  </div>
                </div>
              )}
            </div>
          )}

          {mode === "outbound" && (
            <div className={`${cardClass} space-y-4`}>
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-extrabold text-[#141c27]">
                  Scan Keluar Project (Outbound ke Peta NOC)
                </h2>
                <p className="text-[11px] text-[#555d68]">
                  Memindai 1 Hardcase otomatis membawa seluruh Kabinet di dalamnya dan mengurangi stok gudang asal.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Target Titik Project NOC *
                  </label>
                  <select
                    value={targetSiteId}
                    onChange={(e) => setTargetSiteId(e.target.value)}
                    className={inputClass}
                  >
                    {sites.length === 0 ? (
                      <option value="">Belum ada titik project NOC</option>
                    ) : (
                      sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.location})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Catatan Pengiriman (Opsional)
                  </label>
                  <input
                    type="text"
                    value={outboundNote}
                    onChange={(e) => setOutboundNote(e.target.value)}
                    placeholder="Contoh: Kirim tim shift pagi via armada 1"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[#141c27]">
                  Daftar Unit Outbound ({outboundQueue.length} item dipindai)
                </p>
                {outboundQueue.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                    <Box className="mx-auto mb-1.5 h-6 w-6 text-slate-300" />
                    Belum ada unit yang dipindai keluar.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {outboundQueue.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#fafbfd] px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-[#141c27] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white">
                              {u.unitType}
                            </span>
                            <span className="rounded bg-[#fff4ef] px-1.5 py-0.5 text-[10px] font-bold text-[#f25f22]">
                              {getBranchLabel(u.branch)}
                            </span>
                            {u.unitType === "HARDCASE" && (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                Auto +{u.childCount} kabinet terisi
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate font-bold text-[#141c27]">
                            {u.name}
                          </p>
                          <p className="font-mono text-[10.5px] text-[#555d68]">
                            {u.barcodeUid}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setOutboundQueue((prev) =>
                              prev.filter((item) => item.id !== u.id),
                            )
                          }
                          className="cursor-pointer text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <VisitigaButton
                  type="button"
                  disabled={
                    submitting || !targetSiteId || outboundQueue.length === 0
                  }
                  onClick={() => void handleConfirmOutbound()}
                >
                  <ArrowUpRight className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Memproses Outbound..."
                      : "Konfirmasi Keluar & Deploy ke NOC"}
                  </span>
                </VisitigaButton>
              </div>
            </div>
          )}

          {mode === "return" && (
            <div className={`${cardClass} space-y-4`}>
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-extrabold text-[#141c27]">
                  Scan Kembali dari Project NOC (Return)
                </h2>
                <p className="text-[11px] text-[#555d68]">
                  Unit yang kembali berstatus AVAILABLE akan otomatis menambah stok gudang asal dan menutup manifest pada titik project NOC.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Kondisi Pengembalian *
                  </label>
                  <select
                    value={returnCondition}
                    onChange={(e) =>
                      setReturnCondition(
                        e.target.value as
                          | "AVAILABLE"
                          | "MAINTENANCE"
                          | "DAMAGED",
                      )
                    }
                    className={inputClass}
                  >
                    <option value="AVAILABLE">
                      AVAILABLE (Normal &amp; Siap Pakai)
                    </option>
                    <option value="MAINTENANCE">
                      MAINTENANCE (Perlu Pengecekan)
                    </option>
                    <option value="DAMAGED">DAMAGED (Rusak)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Catatan Pengembalian (Opsional)
                  </label>
                  <input
                    type="text"
                    value={returnNote}
                    onChange={(e) => setReturnNote(e.target.value)}
                    placeholder="Contoh: Bongkar event selesai dalam kondisi baik"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[#141c27]">
                  Daftar Unit Kembali ({returnQueue.length})
                </p>
                {returnQueue.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                    Pindai barcode Hardcase atau unit DEPLOYED untuk dikembalikan ke gudang.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {returnQueue.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#fafbfd] px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-[#141c27] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white">
                              {u.unitType}
                            </span>
                            {u.activeManifest && (
                              <span className="text-[10.5px] font-semibold text-blue-700">
                                Dari: {u.activeManifest.site.name}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate font-bold text-[#141c27]">
                            {u.name}
                          </p>
                          <p className="font-mono text-[10.5px] text-[#555d68]">
                            {u.barcodeUid}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setReturnQueue((prev) =>
                              prev.filter((item) => item.id !== u.id),
                            )
                          }
                          className="cursor-pointer text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <VisitigaButton
                  type="button"
                  disabled={submitting || returnQueue.length === 0}
                  onClick={() => void handleConfirmReturn()}
                >
                  <ArrowDownLeft className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Memproses Pengembalian..."
                      : "Konfirmasi Pengembalian"}
                  </span>
                </VisitigaButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
