"use client";

import { LinearBarcode } from "@/components/portal/linear-barcode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Barcode,
  Box,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { usePortalContext } from "@/components/portal/portal-shell";
import { TablePaginationBar } from "@/components/portal/warehouse-views";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { type Branch } from "@/lib/auth";
import {
  createSerializedUnitsBatch,
  deleteSerializedUnit,
  fetchSerializedUnits,
  fetchWarehouseItems,
  updateSerializedUnit,
  type InventoryItemDto,
  type InventoryUnitDto,
  type UnitHardwareType,
  type UnitStatus,
} from "@/lib/portal-api";

const UNIT_TYPE_OPTIONS: ReadonlyArray<{
  value: UnitHardwareType;
  label: string;
}> = [
  { value: "HARDCASE", label: "Hardcase (Kontainer 6/12)" },
  { value: "CABINET", label: "Kabinet LED" },
  { value: "MODULE", label: "Modul LED" },
  { value: "PROCESSOR", label: "Processor / Sending Card" },
  { value: "CABLE", label: "Kabel Power / Data" },
  { value: "OTHER", label: "Perangkat Lainnya" },
];

const STATUS_BADGE: Record<UnitStatus, string> = {
  AVAILABLE: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
  DEPLOYED: "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70",
  MAINTENANCE: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
  DAMAGED: "bg-red-50 text-red-700 ring-1 ring-red-200/70",
};

function inferUnitTypeFromMasterItem(item: InventoryItemDto): UnitHardwareType {
  const haystack = `${item.sku} ${item.name} ${item.subCategory ?? ""}`.toUpperCase();
  if (haystack.includes("HARDCASE") || haystack.includes("FLIGHT")) {
    return "HARDCASE";
  }
  if (haystack.includes("KABINET") || haystack.includes("CABINET")) {
    return "CABINET";
  }
  if (haystack.includes("MODUL") || haystack.includes("MODULE")) {
    return "MODULE";
  }
  if (
    haystack.includes("PROCESSOR") ||
    haystack.includes("SENDING") ||
    haystack.includes("RECEIVING") ||
    haystack.includes("NOVASTAR") ||
    haystack.includes("MRV")
  ) {
    return "PROCESSOR";
  }
  if (haystack.includes("KABEL") || haystack.includes("CABLE")) {
    return "CABLE";
  }
  return "OTHER";
}

const cardClass =
  "rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";
const inputClass =
  "h-9 w-full rounded-lg bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-[#555d68]/65 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors";
const UNITS_PAGE_SIZE = 15;

export function WarehouseUnitsView() {
  const { user, branchOptions, getBranchLabel, lastEvent } = usePortalContext();
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  const [units, setUnits] = useState<InventoryUnitDto[]>([]);
  const [items, setItems] = useState<InventoryItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [branchFilter, setBranchFilter] = useState<Branch | "ALL">(
    isSuperAdmin ? "ALL" : (user.branch ?? "ALL"),
  );
  const [typeFilter, setTypeFilter] = useState<UnitHardwareType | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<UnitStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Batch Generate Modal (Master Barang Terintegrasi)
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchType, setBatchType] = useState<UnitHardwareType>("CABINET");
  const [batchCapacity, setBatchCapacity] = useState<6 | 12>(6);
  const [batchQty, setBatchQty] = useState("1");
  const [batchBranch, setBatchBranch] = useState<Branch>(
    user.branch ?? "BANDUNG",
  );
  const [batchItemId, setBatchItemId] = useState("");
  const [batchSerialPrefix, setBatchSerialPrefix] = useState("");
  const [batchNotes, setBatchNotes] = useState("");
  const queryPrefillAppliedRef = useRef(false);

  // Edit Unit Modal
  const [editingUnit, setEditingUnit] = useState<InventoryUnitDto | null>(null);
  const [editName, setEditName] = useState("");
  const [editSerial, setEditSerial] = useState("");
  const [editStatus, setEditStatus] = useState<
    "AVAILABLE" | "MAINTENANCE" | "DAMAGED"
  >("AVAILABLE");
  const [editNotes, setEditNotes] = useState("");

  // Sticker Preview Modal (Printable QR)
  const [printUnits, setPrintUnits] = useState<InventoryUnitDto[] | null>(null);

  const fetchUnitsAndItems = useCallback(async () => {
    const [unitList, itemList] = await Promise.all([
      fetchSerializedUnits({
        branch: branchFilter,
      }),
      fetchWarehouseItems({
        branch: isSuperAdmin ? undefined : user.branch,
      }),
    ]);
    return { unitList, itemList };
  }, [branchFilter, isSuperAdmin, user.branch]);

  const loadData = useCallback(async () => {
    try {
      const { unitList, itemList } = await fetchUnitsAndItems();
      setUnits(unitList);
      setItems(itemList);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat daftar unit barcode.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchUnitsAndItems]);

  useEffect(() => {
    let active = true;
    void fetchUnitsAndItems()
      .then(({ unitList, itemList }) => {
        if (!active) return;
        setUnits(unitList);
        setItems(itemList);
        if (!queryPrefillAppliedRef.current && typeof window !== "undefined") {
          const reqItemId = new URLSearchParams(window.location.search).get("itemId");
          const match = reqItemId ? itemList.find((it) => it.id === reqItemId) : null;
          if (match) {
            queryPrefillAppliedRef.current = true;
            const barcoded = unitList.filter(
              (u) => u.itemId === match.id && u.status === "AVAILABLE",
            ).length;
            const unbarcoded = Math.max(0, match.availableStock - barcoded);
            const inferred = inferUnitTypeFromMasterItem(match);
            setBatchBranch(match.branch ?? "BANDUNG");
            setBatchItemId(match.id);
            setBatchType(inferred);
            if (inferred === "HARDCASE") {
              setBatchCapacity(match.name.includes("12") ? 12 : 6);
            }
            setBatchQty(String(unbarcoded > 0 ? Math.min(unbarcoded, 200) : 1));
            setBatchSerialPrefix("");
            setBatchNotes("");
            setError(null);
            setBatchOpen(true);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar unit barcode.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchUnitsAndItems]);

  useEffect(() => {
    if (!lastEvent) return;
    let active = true;
    void fetchUnitsAndItems()
      .then(({ unitList, itemList }) => {
        if (!active) return;
        setUnits(unitList);
        setItems(itemList);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [lastEvent, fetchUnitsAndItems]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((u) => {
      if (typeFilter !== "ALL" && u.unitType !== typeFilter) return false;
      if (statusFilter !== "ALL" && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.barcodeUid.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        (u.serialNumber ?? "").toLowerCase().includes(q) ||
        (u.item?.sku ?? "").toLowerCase().includes(q)
      );
    });
  }, [units, typeFilter, statusFilter, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredUnits.length / UNITS_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const paginatedUnits = useMemo(() => {
    const start = (safePage - 1) * UNITS_PAGE_SIZE;
    return filteredUnits.slice(start, start + UNITS_PAGE_SIZE);
  }, [filteredUnits, safePage]);

  const availableBarcodedByItemId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of units) {
      if (u.itemId && u.status === "AVAILABLE") {
        counts.set(u.itemId, (counts.get(u.itemId) ?? 0) + 1);
      }
    }
    return counts;
  }, [units]);

  const ownItemsForBatch = useMemo(() => {
    const targetBranch = isSuperAdmin ? batchBranch : user.branch;
    return items.filter((it) => !targetBranch || it.branch === targetBranch);
  }, [items, isSuperAdmin, batchBranch, user.branch]);

  const selectedMasterItem = useMemo(
    () => items.find((it) => it.id === batchItemId) ?? null,
    [items, batchItemId],
  );

  const selectedMasterStats = useMemo(() => {
    if (!selectedMasterItem) return null;
    const barcoded = availableBarcodedByItemId.get(selectedMasterItem.id) ?? 0;
    const unbarcoded = Math.max(0, selectedMasterItem.availableStock - barcoded);
    return { barcoded, unbarcoded };
  }, [selectedMasterItem, availableBarcodedByItemId]);

  const applyMasterItemSelection = useCallback(
    (item: InventoryItemDto) => {
      const inferred = inferUnitTypeFromMasterItem(item);
      const barcoded = availableBarcodedByItemId.get(item.id) ?? 0;
      const unbarcoded = Math.max(0, item.availableStock - barcoded);
      setBatchBranch(item.branch ?? "BANDUNG");
      setBatchItemId(item.id);
      setBatchType(inferred);
      if (inferred === "HARDCASE") {
        setBatchCapacity(item.name.includes("12") ? 12 : 6);
      }
      setBatchQty(String(unbarcoded > 0 ? Math.min(unbarcoded, 200) : 1));
    },
    [availableBarcodedByItemId],
  );

  const handleOpenBatch = () => {
    const defaultBranch = isSuperAdmin
      ? branchFilter !== "ALL"
        ? branchFilter
        : "BANDUNG"
      : (user.branch ?? "BANDUNG");
    const branchItems = items.filter((it) => it.branch === defaultBranch);
    const firstUnbarcoded =
      branchItems.find((it) => {
        const barcoded = availableBarcodedByItemId.get(it.id) ?? 0;
        return it.availableStock - barcoded > 0;
      }) ?? branchItems[0];

    setBatchBranch(defaultBranch);
    setBatchSerialPrefix("");
    setBatchNotes("");
    setError(null);

    if (firstUnbarcoded) {
      applyMasterItemSelection(firstUnbarcoded);
    } else {
      setBatchItemId("");
      setBatchType("CABINET");
      setBatchCapacity(6);
      setBatchQty("1");
    }
    setBatchOpen(true);
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchItemId || !selectedMasterItem) {
      setError("Pilih barang dari Master Barang (SKU) terlebih dahulu.");
      return;
    }
    const qty = Number(batchQty) || 0;
    const maxUnbarcoded = selectedMasterStats?.unbarcoded ?? 0;
    if (maxUnbarcoded <= 0) {
      setError(
        `Seluruh stok Master (${selectedMasterItem.availableStock} unit) untuk SKU ${selectedMasterItem.sku} sudah memiliki barcode.`,
      );
      return;
    }
    if (qty < 1 || qty > maxUnbarcoded) {
      setError(
        `Jumlah barcode (${qty}) melebihi sisa stok Master yang belum ber-barcode (${maxUnbarcoded} unit).`,
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await createSerializedUnitsBatch({
        name: selectedMasterItem.name,
        unitType: batchType,
        quantity: qty,
        branch: isSuperAdmin ? batchBranch : user.branch,
        ...(batchType === "HARDCASE" ? { capacity: batchCapacity } : {}),
        itemId: batchItemId,
        syncItemStock: false,
        ...(batchSerialPrefix.trim()
          ? { serialPrefix: batchSerialPrefix.trim() }
          : {}),
        ...(batchNotes.trim() ? { notes: batchNotes.trim() } : {}),
      });
      setBatchOpen(false);
      setFeedback(
        `${res.count} barcode batang unik berhasil dibuat untuk Gudang ${getBranchLabel(res.branch)} (labeling stok Master ${selectedMasterItem.sku}).`,
      );
      setPrintUnits(res.units);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal membuat unit barcode baru.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (u: InventoryUnitDto) => {
    setEditingUnit(u);
    setEditName(u.name);
    setEditSerial(u.serialNumber ?? "");
    setEditStatus(
      u.status === "DEPLOYED" ? "AVAILABLE" : u.status,
    );
    setEditNotes(u.notes ?? "");
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    setSubmitting(true);
    setError(null);
    try {
      await updateSerializedUnit(editingUnit.id, {
        name: editName.trim(),
        serialNumber: editSerial.trim(),
        ...(editingUnit.status !== "DEPLOYED" ? { status: editStatus } : {}),
        notes: editNotes.trim(),
      });
      setEditingUnit(null);
      setFeedback(`Unit "${editingUnit.barcodeUid}" berhasil diperbarui.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui unit fisik.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUnit = async (u: InventoryUnitDto) => {
    if (!confirm(`Hapus unit barcode ${u.barcodeUid} (${u.name})?`)) return;
    setError(null);
    try {
      await deleteSerializedUnit(u.id);
      setFeedback(`Unit ${u.barcodeUid} berhasil dihapus.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus unit fisik.",
      );
    }
  };

  const isForeignReadOnly =
    !isSuperAdmin && Boolean(user.branch) && branchFilter !== user.branch;

  return (
    <>
      <div className="space-y-5 print:hidden">
        {/* Header & Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
                Barcode Unik &amp; Unit Fisik
              </h1>
              {!isSuperAdmin && user.branch && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4ef] px-2.5 py-0.5 text-[11px] font-bold text-[#f25f22]">
                  <MapPin className="h-3 w-3" />
                  <span>Gudang {getBranchLabel(user.branch)}</span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#555d68]">
              Generate barcode garis terintegrasi langsung dengan Master Barang (tanpa input ulang), cek stok cabang lain, dan cetak stiker label.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              size="md"
              icon={MapPin}
              ariaLabel="Filter cabang gudang"
              value={branchFilter}
              onChange={(val) => {
                setBranchFilter(val);
                setPage(1);
              }}
              options={[
                { value: "ALL", label: "Semua Cabang", icon: MapPin },
                ...branchOptions.map((b) => ({
                  value: b.value,
                  label: b.label,
                  icon: MapPin,
                })),
              ]}
            />
            {paginatedUnits.length > 0 && (
              <button
                type="button"
                onClick={() => setPrintUnits(paginatedUnits)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Stiker ({paginatedUnits.length})</span>
              </button>
            )}
            <VisitigaButton type="button" size="sm" onClick={handleOpenBatch}>
              <Plus className="h-3.5 w-3.5" />
              <span>Generate Barcode Unit</span>
            </VisitigaButton>
          </div>
        </div>

        {isForeignReadOnly && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Mode Read-Only Lintas Cabang:</strong> Anda dapat melihat ketersediaan unit backup dari cabang lain, tetapi tombol Edit, Hapus, dan Scan Keluar terkunci untuk cabang selain{" "}
              <strong>{getBranchLabel(user.branch)}</strong>.
            </span>
          </div>
        )}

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

        {/* Filter Bar */}
        <div
          className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-3.5`}
        >
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari kode barcode, serial number, atau nama perangkat..."
              className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as UnitHardwareType | "ALL");
                setPage(1);
              }}
              className="h-9 rounded-lg bg-[#eff4ff] px-3 text-xs font-medium text-[#141c27] focus:outline-none"
            >
              <option value="ALL">Semua Tipe Hardware</option>
              {UNIT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.value}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as UnitStatus | "ALL");
                setPage(1);
              }}
              className="h-9 rounded-lg bg-[#eff4ff] px-3 text-xs font-medium text-[#141c27] focus:outline-none"
            >
              <option value="ALL">Semua Status</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="DEPLOYED">DEPLOYED (Di Site)</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="DAMAGED">DAMAGED</option>
            </select>
          </div>
        </div>

        {/* Units Table */}
        <div className={`${cardClass} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-xs">
              <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
                <tr>
                  <th className="px-4 py-3">Barcode UID (Garis)</th>
                  <th className="px-4 py-3">Nama Unit &amp; Tipe</th>
                  <th className="px-4 py-3">Gudang Asal</th>
                  <th className="px-4 py-3">Relasi Hardcase / Site</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-slate-400"
                    >
                      Memuat daftar unit barcode...
                    </td>
                  </tr>
                ) : filteredUnits.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-slate-400"
                    >
                      Belum ada unit barcode yang sesuai filter. Klik &quot;Generate Barcode Unit&quot; dan pilih barang dari Master Barang.
                    </td>
                  </tr>
                ) : (
                  paginatedUnits.map((u) => {
                    const editable = isSuperAdmin || u.branch === user.branch;
                    return (
                      <tr key={u.id} className="hover:bg-[#fafbfd]">
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <div className="max-w-[230px] overflow-x-auto rounded-lg border border-slate-200 bg-white p-1">
                              <LinearBarcode
                                value={u.barcodeUid}
                                barWidth={1.15}
                                height={36}
                                displayValue={false}
                                margin={10}
                                className="max-w-none"
                              />
                            </div>
                            <p className="font-mono text-[11px] font-bold text-[#141c27]">
                              {u.barcodeUid}
                            </p>
                            {u.serialNumber && (
                              <p className="font-mono text-[10px] text-[#555d68]">
                                SN: {u.serialNumber}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#141c27]">{u.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#141c27]">
                              {u.unitType}
                            </span>
                            {u.item && (
                              <span className="font-mono text-[10px] text-[#555d68]">
                                SKU: {u.item.sku}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4ef] px-2.5 py-0.5 text-[10.5px] font-bold text-[#f25f22]">
                            <MapPin className="h-3 w-3" />
                            <span>{getBranchLabel(u.branch)}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          {u.unitType === "HARDCASE" && (
                            <div>
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                                  u.fillStatus === "FULL"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : u.fillStatus === "PARTIAL"
                                      ? "bg-amber-50 text-amber-700"
                                      : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {u.fillStatus} ({u.childCount}/{u.capacity ?? 6} slot)
                              </span>
                            </div>
                          )}
                          {u.parentHardcase && (
                            <p className="text-[#555d68]">
                              Dalam Hardcase:{" "}
                              <span className="font-mono font-bold text-[#141c27]">
                                {u.parentHardcase.barcodeUid}
                              </span>
                            </p>
                          )}
                          {u.activeManifest && (
                            <p className="mt-0.5 font-semibold text-blue-700">
                              Site NOC: {u.activeManifest.site.name}
                            </p>
                          )}
                          {!u.unitType.includes("HARDCASE") &&
                            !u.parentHardcase &&
                            !u.activeManifest && (
                              <span className="text-slate-400">Siap di rak gudang</span>
                            )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                              STATUS_BADGE[u.status]
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Cetak Stiker Barcode"
                              onClick={() => setPrintUnits([u])}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                            >
                              <Barcode className="h-3.5 w-3.5" />
                            </button>
                            {editable ? (
                              <>
                                <button
                                  type="button"
                                  title="Edit Unit"
                                  onClick={() => handleOpenEdit(u)}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Hapus Unit"
                                  onClick={() => void handleDeleteUnit(u)}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500">
                                Read-Only
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <TablePaginationBar
            totalItems={filteredUnits.length}
            page={safePage}
            pageSize={UNITS_PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </div>

      {/* MODAL BATCH GENERATE BARCODE */}
      {batchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:hidden">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Box className="h-5 w-5 text-[#f25f22]" />
                <h2 className="text-base font-extrabold text-[#141c27]">
                  Generate Barcode Unik Per Unit
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBatchOpen(false)}
                className="cursor-pointer text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBatch} className="space-y-3.5">
              {isSuperAdmin && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Gudang Cabang *
                  </label>
                  <select
                    value={batchBranch}
                    onChange={(e) => {
                      const nextBranch = e.target.value;
                      setBatchBranch(nextBranch);
                      const branchMatch = items.find(
                        (it) => it.branch === nextBranch,
                      );
                      if (branchMatch) {
                        applyMasterItemSelection(branchMatch);
                      } else {
                        setBatchItemId("");
                      }
                    }}
                    className={inputClass}
                  >
                    {branchOptions.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Pilih Barang dari Master SKU *
                  </label>
                  <select
                    required
                    value={batchItemId}
                    onChange={(e) => {
                      const found = ownItemsForBatch.find(
                        (it) => it.id === e.target.value,
                      );
                      if (found) applyMasterItemSelection(found);
                      else setBatchItemId("");
                    }}
                    className={inputClass}
                  >
                    <option value="">-- Pilih Barang Master SKU --</option>
                    {ownItemsForBatch.map((it) => {
                      const barcoded = availableBarcodedByItemId.get(it.id) ?? 0;
                      const unbarcoded = Math.max(0, it.availableStock - barcoded);
                      return (
                        <option key={it.id} value={it.id}>
                          {it.sku} — {it.name} (Stok: {it.availableStock}, Belum Barcode: {unbarcoded})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {ownItemsForBatch.length === 0 && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    Belum ada barang di Master Barang untuk cabang ini. Tambahkan barang di menu <strong>Master Barang (SKU)</strong> terlebih dahulu.
                  </p>
                )}

                {selectedMasterItem && selectedMasterStats && (
                  <div className="rounded-xl border border-slate-200 bg-[#fafbfd] p-3 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono font-bold text-[#f25f22]">
                        {selectedMasterItem.sku}
                      </span>
                      <span className="font-mono text-[#555d68]">
                        Cabang {getBranchLabel(selectedMasterItem.branch)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-extrabold text-[#141c27]">
                      {selectedMasterItem.name}
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-center font-mono">
                      <div className="rounded-lg bg-white p-1.5 ring-1 ring-slate-200/70">
                        <p className="text-[9.5px] text-[#555d68]">Stok Master</p>
                        <p className="font-bold text-[#141c27]">
                          {selectedMasterItem.availableStock}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white p-1.5 ring-1 ring-slate-200/70">
                        <p className="text-[9.5px] text-[#555d68]">Ber-Barcode</p>
                        <p className="font-bold text-[#141c27]">
                          {selectedMasterStats.barcoded}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white p-1.5 ring-1 ring-slate-200/70">
                        <p className="text-[9.5px] text-[#555d68]">Belum Barcode</p>
                        <p className="font-bold text-[#f25f22]">
                          {selectedMasterStats.unbarcoded}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Tipe Hardware *
                  </label>
                  <select
                    value={batchType}
                    onChange={(e) =>
                      setBatchType(e.target.value as UnitHardwareType)
                    }
                    className={inputClass}
                  >
                    {UNIT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Jumlah Barcode *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={
                      selectedMasterStats && selectedMasterStats.unbarcoded > 0
                        ? Math.min(200, selectedMasterStats.unbarcoded)
                        : 200
                    }
                    disabled={
                      Boolean(selectedMasterStats) &&
                      selectedMasterStats!.unbarcoded <= 0
                    }
                    value={batchQty}
                    onChange={(e) => setBatchQty(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {batchType === "HARDCASE" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Kapasitas Slot Kabinet Hardcase *
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {([6, 12] as const).map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        onClick={() => setBatchCapacity(cap)}
                        className={`h-9 cursor-pointer rounded-lg border text-xs font-bold ${
                          batchCapacity === cap
                            ? "border-[#f25f22] bg-[#fff4ef] text-[#f25f22]"
                            : "border-slate-200 bg-white text-[#141c27]"
                        }`}
                      >
                        {cap} Kabinet / Hardcase
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedMasterItem && selectedMasterStats && (
                selectedMasterStats.unbarcoded > 0 ? (
                  <div className="rounded-xl border border-[#f25f22]/30 bg-[#fff4ef] px-3 py-2 text-[11px] text-[#141c27]">
                    <span className="font-bold text-[#f25f22]">
                      Mode Labeling Stok Master:
                    </span>{" "}
                    Mencetak stiker barcode untuk stok yang sudah tersedia di Master Barang (stok Master tetap{" "}
                    <strong>{selectedMasterItem.availableStock} unit</strong>).
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    Seluruh stok Master barang ini sudah memiliki barcode (<strong>0 tersisa</strong>). Tambahkan stok terlebih dahulu di menu <strong>Master Barang / Catat Stok Masuk</strong> jika ada barang baru.
                  </div>
                )
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Prefix Serial Number (Opsional)
                  </label>
                  <input
                    type="text"
                    value={batchSerialPrefix}
                    onChange={(e) => setBatchSerialPrefix(e.target.value)}
                    placeholder="Contoh: SN-P39"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={batchNotes}
                    onChange={(e) => setBatchNotes(e.target.value)}
                    placeholder="Contoh: Labeling Rak A1"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBatchOpen(false)}
                  className="h-9 cursor-pointer rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#555d68]"
                >
                  Batal
                </button>
                <VisitigaButton
                  type="submit"
                  size="sm"
                  disabled={
                    submitting ||
                    !batchItemId ||
                    Boolean(
                      selectedMasterStats && selectedMasterStats.unbarcoded <= 0,
                    )
                  }
                >
                  {submitting ? "Membuat Barcode..." : "Generate & Cetak Stiker"}
                </VisitigaButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT UNIT */}
      {editingUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#141c27]">
                Edit Unit ({editingUnit.barcodeUid})
              </h2>
              <button
                type="button"
                onClick={() => setEditingUnit(null)}
                className="cursor-pointer text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Nama Unit
                </label>
                <input
                  required
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Serial Number
                </label>
                <input
                  type="text"
                  value={editSerial}
                  onChange={(e) => setEditSerial(e.target.value)}
                  className={inputClass}
                />
              </div>
              {editingUnit.status !== "DEPLOYED" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Status Kondisi
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(
                        e.target.value as
                          | "AVAILABLE"
                          | "MAINTENANCE"
                          | "DAMAGED",
                      )
                    }
                    className={inputClass}
                  >
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                    <option value="DAMAGED">DAMAGED</option>
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Catatan
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUnit(null)}
                  className="h-9 cursor-pointer rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#555d68]"
                >
                  Batal
                </button>
                <VisitigaButton type="submit" size="sm" disabled={submitting}>
                  {submitting ? "Menyimpan..." : "Simpan"}
                </VisitigaButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL / PRINT SHEET STIKER BARCODE GARIS */}
      {printUnits && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4 print:static print:bg-white print:p-0">
          <div className="mx-auto max-w-4xl rounded-2xl bg-white p-6 shadow-xl print:max-w-none print:rounded-none print:p-0 print:shadow-none">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <div>
                <h2 className="text-base font-extrabold text-[#141c27]">
                  Cetak Stiker Barcode Garis ({printUnits.length} unit)
                </h2>
                <p className="text-xs text-[#555d68]">
                  Tempelkan stiker barcode garis (Code 128) pada fisik unit atau Hardcase untuk dipindai scanner USB atau kamera smartphone.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <VisitigaButton
                  type="button"
                  size="sm"
                  onClick={() => window.print()}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak Stiker</span>
                </VisitigaButton>
                <button
                  type="button"
                  onClick={() => setPrintUnits(null)}
                  className="h-9 cursor-pointer rounded-xl border border-slate-200 px-3 text-xs font-semibold text-[#555d68]"
                >
                  Tutup
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2">
              {printUnits.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-dashed border-slate-400 bg-white p-3 break-inside-avoid"
                >
                  <div className="min-w-0 text-[10px]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[9px] font-bold uppercase text-[#f25f22]">
                        VISITIGA · {getBranchLabel(u.branch)}
                      </p>
                      <span className="font-mono text-[9px] font-bold text-[#555d68]">
                        {u.unitType}
                        {u.capacity ? ` (${u.capacity} Slot)` : ""}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-extrabold text-[#141c27]">
                      {u.name}
                    </p>
                    {u.serialNumber && (
                      <p className="font-mono text-[9.5px] text-[#555d68]">
                        SN: {u.serialNumber}
                      </p>
                    )}
                  </div>
                  <div className="flex justify-center border-t border-slate-100 pt-2">
                    <LinearBarcode
                      value={u.barcodeUid}
                      barWidth={1.25}
                      height={48}
                      displayValue
                      fontSize={11}
                      margin={8}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
