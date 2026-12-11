"use client";

import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { usePortalContext } from "@/components/portal/portal-shell";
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

const cardClass =
  "rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";
const inputClass =
  "h-9 w-full rounded-lg bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-[#555d68]/65 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors";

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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Batch Generate Modal
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchName, setBatchName] = useState("");
  const [batchType, setBatchType] = useState<UnitHardwareType>("CABINET");
  const [batchCapacity, setBatchCapacity] = useState<6 | 12>(6);
  const [batchQty, setBatchQty] = useState("1");
  const [batchBranch, setBatchBranch] = useState<Branch>(
    user.branch ?? "BANDUNG",
  );
  const [batchItemId, setBatchItemId] = useState("");
  const [batchSerialPrefix, setBatchSerialPrefix] = useState("");
  const [batchNotes, setBatchNotes] = useState("");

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
        unitType: typeFilter === "ALL" ? undefined : typeFilter,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        search: search.trim() || undefined,
      }),
      fetchWarehouseItems({
        branch: isSuperAdmin ? undefined : user.branch,
      }),
    ]);
    return { unitList, itemList };
  }, [branchFilter, typeFilter, statusFilter, search, isSuperAdmin, user.branch]);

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

  const ownItemsForBatch = useMemo(() => {
    const targetBranch = isSuperAdmin ? batchBranch : user.branch;
    return items.filter((it) => !targetBranch || it.branch === targetBranch);
  }, [items, isSuperAdmin, batchBranch, user.branch]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleOpenBatch = () => {
    setBatchName("");
    setBatchType("CABINET");
    setBatchCapacity(6);
    setBatchQty("1");
    setBatchBranch(
      isSuperAdmin
        ? branchFilter !== "ALL"
          ? branchFilter
          : "BANDUNG"
        : (user.branch ?? "BANDUNG"),
    );
    setBatchItemId("");
    setBatchSerialPrefix("");
    setBatchNotes("");
    setError(null);
    setBatchOpen(true);
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await createSerializedUnitsBatch({
        name: batchName.trim(),
        unitType: batchType,
        quantity: Number(batchQty) || 1,
        branch: isSuperAdmin ? batchBranch : user.branch,
        ...(batchType === "HARDCASE" ? { capacity: batchCapacity } : {}),
        ...(batchItemId ? { itemId: batchItemId, syncItemStock: true } : {}),
        ...(batchSerialPrefix.trim()
          ? { serialPrefix: batchSerialPrefix.trim() }
          : {}),
        ...(batchNotes.trim() ? { notes: batchNotes.trim() } : {}),
      });
      setBatchOpen(false);
      setFeedback(
        `${res.count} unit barcode unik berhasil dibuat untuk Gudang ${getBranchLabel(res.branch)}.`,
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
      setSelectedIds((prev) => prev.filter((id) => id !== u.id));
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus unit fisik.",
      );
    }
  };

  const openPrintSelected = () => {
    const picked = units.filter((u) => selectedIds.includes(u.id));
    if (picked.length > 0) setPrintUnits(picked);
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
              Generate QR/Barcode unik per unit fisik (Modul, Kabinet, Hardcase 6/12 slot), cek stok cabang lain, dan cetak stiker label.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              size="md"
              icon={MapPin}
              ariaLabel="Filter cabang gudang"
              value={branchFilter}
              onChange={setBranchFilter}
              options={[
                { value: "ALL", label: "Semua Cabang", icon: MapPin },
                ...branchOptions.map((b) => ({
                  value: b.value,
                  label: b.label,
                  icon: MapPin,
                })),
              ]}
            />
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={openPrintSelected}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Stiker ({selectedIds.length})</span>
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode barcode, serial number, atau nama perangkat..."
              className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as UnitHardwareType | "ALL")
              }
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
              onChange={(e) =>
                setStatusFilter(e.target.value as UnitStatus | "ALL")
              }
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
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua unit"
                      checked={
                        units.length > 0 && selectedIds.length === units.length
                      }
                      onChange={(e) =>
                        setSelectedIds(
                          e.target.checked ? units.map((u) => u.id) : [],
                        )
                      }
                    />
                  </th>
                  <th className="px-4 py-3">Barcode UID &amp; QR</th>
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
                      colSpan={7}
                      className="px-5 py-10 text-center text-slate-400"
                    >
                      Memuat daftar unit barcode...
                    </td>
                  </tr>
                ) : units.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-slate-400"
                    >
                      Belum ada unit barcode yang sesuai filter. Klik &quot;Generate Barcode Unit&quot; untuk mendaftarkan unit fisik baru.
                    </td>
                  </tr>
                ) : (
                  units.map((u) => {
                    const editable = isSuperAdmin || u.branch === user.branch;
                    return (
                      <tr key={u.id} className="hover:bg-[#fafbfd]">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(u.id)}
                            onChange={() => toggleSelect(u.id)}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="rounded-lg border border-slate-200 bg-white p-1">
                              <QRCodeSVG value={u.barcodeUid} size={36} />
                            </div>
                            <div>
                              <p className="font-mono text-[11px] font-bold text-[#141c27]">
                                {u.barcodeUid}
                              </p>
                              {u.serialNumber && (
                                <p className="font-mono text-[10px] text-[#555d68]">
                                  SN: {u.serialNumber}
                                </p>
                              )}
                            </div>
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
                              title="Cetak Stiker QR"
                              onClick={() => setPrintUnits([u])}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                            >
                              <QrCode className="h-3.5 w-3.5" />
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
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Nama Perangkat / Barang *
                </label>
                <input
                  required
                  type="text"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="Contoh: Modul LED P3.9 / Hardcase 6-Slot"
                  className={inputClass}
                />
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
                    Jumlah Unit (1 - 200) *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={200}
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

              <div className="grid gap-3 sm:grid-cols-2">
                {isSuperAdmin && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                      Gudang Cabang *
                    </label>
                    <select
                      value={batchBranch}
                      onChange={(e) => {
                        setBatchBranch(e.target.value);
                        setBatchItemId("");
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
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Hubungkan ke Master SKU (Sinkron Stok Otomatis)
                </label>
                <select
                  value={batchItemId}
                  onChange={(e) => setBatchItemId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">-- Tidak dihubungkan ke Master SKU --</option>
                  {ownItemsForBatch.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.sku} — {it.name} (Stok: {it.availableStock})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={batchNotes}
                  onChange={(e) => setBatchNotes(e.target.value)}
                  placeholder="Contoh: Pengadaan Batch Des 2026"
                  className={inputClass}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBatchOpen(false)}
                  className="h-9 cursor-pointer rounded-xl border border-slate-200 px-4 text-xs font-semibold text-[#555d68]"
                >
                  Batal
                </button>
                <VisitigaButton type="submit" size="sm" disabled={submitting}>
                  {submitting ? "Membuat Barcode..." : "Generate & Lihat Stiker"}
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

      {/* MODAL / PRINT SHEET STIKER QR CODE */}
      {printUnits && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4 print:static print:bg-white print:p-0">
          <div className="mx-auto max-w-4xl rounded-2xl bg-white p-6 shadow-xl print:max-w-none print:rounded-none print:p-0 print:shadow-none">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <div>
                <h2 className="text-base font-extrabold text-[#141c27]">
                  Cetak Stiker Label QR / Barcode ({printUnits.length} unit)
                </h2>
                <p className="text-xs text-[#555d68]">
                  Tempelkan stiker pada fisik unit atau Hardcase untuk dipindai kamera saat packing dan pengiriman project.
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

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3">
              {printUnits.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center gap-3 rounded-xl border border-dashed border-slate-400 p-3 break-inside-avoid"
                >
                  <QRCodeSVG value={u.barcodeUid} size={74} />
                  <div className="min-w-0 flex-1 text-[10px]">
                    <p className="font-mono text-[9px] font-bold uppercase text-[#f25f22]">
                      VISITIGA · {getBranchLabel(u.branch)}
                    </p>
                    <p className="truncate text-xs font-extrabold text-[#141c27]">
                      {u.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] font-bold text-[#141c27]">
                      {u.barcodeUid}
                    </p>
                    <p className="font-mono text-[9.5px] text-[#555d68]">
                      {u.unitType}
                      {u.capacity ? ` (${u.capacity} Slot)` : ""}
                      {u.serialNumber ? ` · ${u.serialNumber}` : ""}
                    </p>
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
