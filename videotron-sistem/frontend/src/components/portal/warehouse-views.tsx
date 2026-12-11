"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Barcode,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Layers,
  MapPin,
  MoreVertical,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Warehouse,
  X,
} from "lucide-react";
import { usePortalContext } from "@/components/portal/portal-shell";
import {
  PrintDocumentHeader,
  PrintSignatureGrid,
} from "@/components/portal/print-document-layout";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { KebabMenu, type KebabMenuItem } from "@/components/ui/kebab-menu";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { type Branch } from "@/lib/auth";
import {
  createWarehouseItem,
  createWarehouseMovement,
  createWarehouseSubCategory,
  deleteWarehouseItem,
  downloadWarehouseReportFile,
  fetchMonthlyWarehouseReport,
  fetchWarehouseAlerts,
  fetchWarehouseItems,
  fetchWarehouseMovements,
  fetchWarehouseSubCategories,
  submitStockOpname,
  updateWarehouseItem,
  type InventoryItemDto,
  type ItemCategory,
  type MonthlyWarehouseReportDto,
  type StockMovementDto,
  type WarehouseSubCategoryDto,
} from "@/lib/portal-api";

export type WarehouseSection =
  | "overview"
  | "master"
  | "movements"
  | "opname"
  | "reports";

const SECTION_META: Record<
  WarehouseSection,
  { title: string; subtitle: string }
> = {
  overview: {
    title: "Ringkasan Gudang & Peringatan Stok",
    subtitle:
      "Pantau ketersediaan komponen LED, unit terpasang di lapangan, dan peringatan batas minimum dinamis.",
  },
  master: {
    title: "Master Barang (SKU) & Aturan Kategori",
    subtitle:
      "Kelola katalog suku cadang, perkakas kerja, bahan habis pakai, serta persentase batas minimum stok.",
  },
  movements: {
    title: "Mutasi Stok Gudang",
    subtitle:
      "Catat stok masuk (IN) dan telusuri seluruh riwayat keluar-masuk barang secara real-time.",
  },
  opname: {
    title: "Stock Opname Berkala",
    subtitle:
      "Cocokkan jumlah fisik di rak gudang dengan catatan sistem (WEEKLY_OPNAME / DAMAGED_OUT).",
  },
  reports: {
    title: "Laporan Bulanan Inventaris",
    subtitle:
      "Rekapitulasi mutasi bulanan dan unduh dokumen resmi berformat Excel (.xlsx) atau PDF (.pdf).",
  },
};

const CATEGORY_LABELS: Record<ItemCategory, string> = {
  SPAREPART_ASSET: "Suku Cadang & Aset",
  TOOLS_EQUIPMENT: "Perkakas & Alat",
  CONSUMABLE: "Bahan Habis Pakai",
};

function getCurrentMonthString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function RowKebabMenu({ actions }: { actions: KebabMenuItem[] }) {
  return <KebabMenu ariaLabel="Menu aksi" items={actions} />;
}

const cardClass =
  "rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";
const inputClass =
  "h-9 w-full rounded-lg bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-[#555d68]/65 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors";

const PAGE_SIZE = 10;

export function TablePaginationBar({
  totalItems,
  page,
  pageSize = PAGE_SIZE,
  onPageChange,
}: {
  totalItems: number;
  page: number;
  pageSize?: number;
  onPageChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-[#e4e7ec] bg-[#fafbfd] px-4 py-3 text-xs text-[#555d68]">
      <span>
        Menampilkan <strong className="text-[#141c27]">{startIdx}</strong>–
        <strong className="text-[#141c27]">{endIdx}</strong> dari{" "}
        <strong className="text-[#141c27]">{totalItems}</strong> data
      </span>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Sebelumnya
        </button>
        <span className="px-2 font-mono text-[11px] font-bold text-[#141c27]">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Berikutnya
        </button>
      </div>
    </div>
  );
}

export function WarehouseView({ section }: { section: WarehouseSection }) {
  const { user, lastEvent, branchOptions, getBranchLabel } = usePortalContext();
  const meta = SECTION_META[section];
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  const [items, setItems] = useState<InventoryItemDto[]>([]);
  const [alerts, setAlerts] = useState<InventoryItemDto[]>([]);
  const [subCategories, setSubCategories] = useState<WarehouseSubCategoryDto[]>(
    [],
  );
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [reportMonth, setReportMonth] = useState(getCurrentMonthString());
  const [report, setReport] = useState<MonthlyWarehouseReportDto | null>(null);

  const [loading, setLoading] = useState(true);
  const [branchFilter, setBranchFilter] = useState<Branch | "ALL">(
    user.role === "SUPER_ADMIN" ? "ALL" : (user.branch ?? "ALL"),
  );
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<ItemCategory | "ALL">(
    "ALL",
  );
  const [stockStatusFilter, setStockStatusFilter] = useState<
    "ALL" | "LOW" | "SAFE"
  >("ALL");
  const [movementTypeFilter, setMovementTypeFilter] = useState<
    "ALL" | "IN" | "SERVICE_PART_OUT" | "DAMAGED_OUT" | "WEEKLY_OPNAME"
  >("ALL");
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add/Edit Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItemDto | null>(null);
  const [sku, setSku] = useState("");
  const [itemBranch, setItemBranch] = useState<Branch>("BANDUNG");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ItemCategory>("SPAREPART_ASSET");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [availableStock, setAvailableStock] = useState("0");
  const [installedStock, setInstalledStock] = useState("0");
  const [description, setDescription] = useState("");

  // Sub-category quick create
  const [newSubName, setNewSubName] = useState("");
  const [newSubPercent, setNewSubPercent] = useState("10");

  // Stock In Movement Form
  const [movItemId, setMovItemId] = useState("");
  const [movQty, setMovQty] = useState("1");
  const [movNotes, setMovNotes] = useState("");

  // Opname Form
  const [opnameItemId, setOpnameItemId] = useState("");
  const [physicalCount, setPhysicalCount] = useState("0");
  const [discrepancyType, setDiscrepancyType] = useState<
    "WEEKLY_OPNAME" | "DAMAGED_OUT"
  >("WEEKLY_OPNAME");
  const [opnameNotes, setOpnameNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState<"excel" | "pdf" | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const activeBranch = branchFilter === "ALL" ? "ALL" : branchFilter;
      const [itemList, alertList, subList, movList, monthlyRep] =
        await Promise.all([
          fetchWarehouseItems({ branch: activeBranch }),
          fetchWarehouseAlerts(activeBranch),
          fetchWarehouseSubCategories(),
          fetchWarehouseMovements({ branch: activeBranch }),
          fetchMonthlyWarehouseReport(
            reportMonth,
            activeBranch === "ALL" ? undefined : activeBranch,
          ).catch(() => null),
        ]);
      setItems(itemList);
      setAlerts(alertList);
      setSubCategories(subList);
      setMovements(movList);
      setReport(monthlyRep);
      if (itemList.length > 0) {
        setMovItemId((prev) =>
          itemList.some((i) => i.id === prev) ? prev : itemList[0].id,
        );
        setOpnameItemId((prev) =>
          itemList.some((i) => i.id === prev) ? prev : itemList[0].id,
        );
      } else {
        setMovItemId("");
        setOpnameItemId("");
      }
    } finally {
      setLoading(false);
    }
  }, [reportMonth, branchFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (lastEvent) {
      void loadAll();
    }
  }, [lastEvent, loadAll]);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, stockStatusFilter, movementTypeFilter, section]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilter !== "ALL" && it.category !== categoryFilter)
        return false;
      if (stockStatusFilter === "LOW" && !it.isLowStock) return false;
      if (stockStatusFilter === "SAFE" && it.isLowStock) return false;
      if (!q) return true;
      return (
        it.sku.toLowerCase().includes(q) || it.name.toLowerCase().includes(q)
      );
    });
  }, [items, categoryFilter, stockStatusFilter, search]);

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      if (categoryFilter !== "ALL" && a.category !== categoryFilter)
        return false;
      if (!q) return true;
      return (
        a.sku.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
      );
    });
  }, [alerts, categoryFilter, search]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (movementTypeFilter !== "ALL" && m.type !== movementTypeFilter)
        return false;
      if (!q) return true;
      return (
        (m.item?.sku ?? "").toLowerCase().includes(q) ||
        (m.item?.name ?? "").toLowerCase().includes(q) ||
        (m.notes ?? "").toLowerCase().includes(q) ||
        (m.recordedBy?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [movements, movementTypeFilter, search]);

  const filteredOpnameMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (m.type !== "WEEKLY_OPNAME" && m.type !== "DAMAGED_OUT") return false;
      if (
        movementTypeFilter !== "ALL" &&
        movementTypeFilter !== m.type
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (m.item?.sku ?? "").toLowerCase().includes(q) ||
        (m.notes ?? "").toLowerCase().includes(q)
      );
    });
  }, [movements, movementTypeFilter, search]);

  const selectedOpnameItem = useMemo(
    () => items.find((i) => i.id === opnameItemId) ?? null,
    [items, opnameItemId],
  );

  useEffect(() => {
    if (selectedOpnameItem) {
      setPhysicalCount(String(selectedOpnameItem.availableStock));
    }
  }, [selectedOpnameItem]);

  const openAddItem = () => {
    setEditingItem(null);
    setSku("");
    setItemBranch(
      isSuperAdmin
        ? branchFilter === "ALL"
          ? "BANDUNG"
          : branchFilter
        : (user.branch ?? "BANDUNG"),
    );
    setName("");
    setCategory("SPAREPART_ASSET");
    setSubCategoryId(subCategories[0]?.id ?? "");
    setAvailableStock("0");
    setInstalledStock("0");
    setDescription("");
    setError(null);
    setItemModalOpen(true);
  };

  const openEditItem = (item: InventoryItemDto) => {
    setEditingItem(item);
    setSku(item.sku);
    setName(item.name);
    setCategory(item.category);
    setSubCategoryId(item.subCategoryId ?? "");
    setAvailableStock(String(item.availableStock));
    setInstalledStock(String(item.installedStock));
    setDescription(item.description ?? "");
    setError(null);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        sku: sku.trim(),
        name: name.trim(),
        category,
        subCategoryId: subCategoryId || undefined,
        availableStock: Number(availableStock),
        installedStock: Number(installedStock),
        description: description.trim() || undefined,
      };
      if (editingItem) {
        await updateWarehouseItem(editingItem.id, payload);
        setFeedback(`SKU ${payload.sku} berhasil diperbarui.`);
      } else {
        await createWarehouseItem({
          ...payload,
          branch: isSuperAdmin ? itemBranch : undefined,
        });
        setFeedback(`SKU ${payload.sku} ditambahkan ke Master Gudang.`);
      }
      setItemModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan barang.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteItem = async (item: InventoryItemDto) => {
    if (!confirm(`Hapus SKU ${item.sku} (${item.name})?`)) return;
    try {
      await deleteWarehouseItem(item.id);
      setFeedback(`SKU ${item.sku} dihapus.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus barang.");
    }
  };

  const handleCreateSubCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await createWarehouseSubCategory({
        name: newSubName.trim(),
        minStockPercent: Number(newSubPercent),
      });
      setNewSubName("");
      setFeedback("Sub-kategori & aturan stok minimum dinamis ditambahkan.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membuat sub-kategori.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStockInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movItemId) return;
    setSubmitting(true);
    setError(null);
    try {
      await createWarehouseMovement({
        itemId: movItemId,
        type: "IN",
        quantity: Number(movQty),
        notes: movNotes.trim() || "Restock masuk gudang",
      });
      setMovNotes("");
      setMovQty("1");
      setFeedback("Mutasi stok masuk (IN) berhasil dicatat.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mencatat mutasi.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpnameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opnameItemId) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitStockOpname({
        itemId: opnameItemId,
        physicalCount: Number(physicalCount),
        discrepancyType,
        notes: opnameNotes.trim() || undefined,
      });
      setOpnameNotes("");
      setFeedback(
        "Stock Opname berhasil disimpan, availableStock & lastOpnameAt diperbarui.",
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan opname.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (format: "excel" | "pdf") => {
    setDownloading(format);
    setError(null);
    try {
      await downloadWarehouseReportFile(
        format,
        reportMonth,
        branchFilter !== "ALL" ? branchFilter : undefined,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengunduh file laporan.",
      );
    } finally {
      setDownloading(null);
    }
  };

  return (
    <>
      <div className="space-y-5 print:hidden">
      {/* Clean Page Header (No duplicate tab bar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
              {meta.title}
            </h1>
            {!isSuperAdmin && user.branch && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4ef] px-2.5 py-0.5 text-[11px] font-bold text-[#f25f22]">
                <MapPin className="h-3 w-3" />
                <span>Cabang {getBranchLabel(user.branch)}</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#555d68]">{meta.subtitle}</p>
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
          {(section === "overview" || section === "master") && (
            <VisitigaButton type="button" size="sm" onClick={openAddItem}>
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah SKU</span>
            </VisitigaButton>
          )}
        </div>
      </div>

      {!isSuperAdmin && user.branch && branchFilter !== user.branch && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Mode Read-Only Lintas Cabang:</strong> Anda sedang melihat stok{" "}
            {branchFilter === "ALL"
              ? "seluruh cabang"
              : getBranchLabel(branchFilter)}
            . Tambah, Edit, Hapus, Mutasi, dan Stock Opname hanya aktif untuk unit
            milik Gudang <strong>{getBranchLabel(user.branch)}</strong>.
          </span>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* SECTION: OVERVIEW & ALERTS */}
      {section === "overview" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className={`${cardClass} p-5`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#555d68]">
                  Total Master SKU
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eff4ff] text-[#141c27]">
                  <Box className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#141c27]">
                {items.length}
              </p>
              <p className="mt-1 text-[11px] text-[#555d68]">
                {branchFilter === "ALL"
                  ? "Terdaftar di seluruh cabang"
                  : `Terdaftar di Gudang ${getBranchLabel(branchFilter)}`}
              </p>
            </div>

            <div className={`${cardClass} p-5`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#555d68]">
                  Peringatan Stok Menipis
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
                  <AlertTriangle className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#f25f22]">
                {alerts.length}
              </p>
              <p className="mt-1 text-[11px] text-[#555d68]">
                Di bawah ambang dinamis installedStock
              </p>
            </div>

            <div className={`${cardClass} p-5`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#555d68]">
                  Unit Terpasang di Lapangan
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Warehouse className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#141c27]">
                {items.reduce((acc, i) => acc + i.installedStock, 0)}
              </p>
              <p className="mt-1 text-[11px] text-[#555d68]">
                Total unit aktif terpasang
              </p>
            </div>
          </div>

          <div className={`${cardClass} flex flex-col overflow-visible`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e7ec] px-5 py-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#f25f22]" />
                <h2 className="text-sm font-bold text-[#141c27]">
                  Daftar Stok di Bawah Batas Minimum Dinamis
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-52">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari SKU / barang..."
                    className="h-8 w-full rounded-lg bg-[#eff4ff] pr-2.5 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
                <FilterDropdown
                  icon={Layers}
                  ariaLabel="Filter kategori barang"
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={[
                    { value: "ALL", label: "Semua Kategori", icon: Layers },
                    { value: "SPAREPART_ASSET", label: "Suku Cadang & Aset", icon: Box },
                    { value: "TOOLS_EQUIPMENT", label: "Perkakas & Alat", icon: Box },
                    { value: "CONSUMABLE", label: "Bahan Habis Pakai", icon: Box },
                  ]}
                />
                <Link
                  href="/portal/warehouse/master"
                  className="text-xs font-semibold text-[#f25f22] hover:underline"
                >
                  Lihat Semua SKU →
                </Link>
              </div>
            </div>

            {filteredAlerts.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                {alerts.length === 0
                  ? "Seluruh stok berada di atas batas minimum dinamis."
                  : "Tidak ada stok menipis yang sesuai pencarian/filter."}
              </p>
            ) : (
              <>
                <div className="flex-1 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
                      <tr>
                        <th className="px-5 py-3">SKU</th>
                        <th className="px-5 py-3">Nama Barang</th>
                        <th className="px-5 py-3">Tersedia</th>
                        <th className="px-5 py-3">Terpasang</th>
                        <th className="px-5 py-3">Batas Min</th>
                        <th className="px-5 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAlerts
                        .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                        .map((a) => (
                          <tr key={a.id} className="hover:bg-[#fafbfd]">
                            <td className="px-5 py-3 font-mono font-bold text-[#141c27]">
                              {a.sku}
                            </td>
                            <td className="px-5 py-3 font-semibold text-[#141c27]">
                              {a.name}
                            </td>
                            <td className="px-5 py-3 font-mono font-bold text-red-600">
                              {a.availableStock}
                            </td>
                            <td className="px-5 py-3 font-mono text-[#555d68]">
                              {a.installedStock} ({a.minStockPercent}%)
                            </td>
                            <td className="px-5 py-3 font-mono font-bold text-[#f25f22]">
                              {a.minStockAlert}
                            </td>
                            <td className="px-5 py-3 text-right">
                              {isSuperAdmin || a.branch === user.branch ? (
                                <RowKebabMenu
                                  actions={[
                                    {
                                      label: "Edit Barang",
                                      icon: Pencil,
                                      onClick: () => openEditItem(a),
                                    },
                                    {
                                      label: "Stock Opname",
                                      icon: ClipboardCheck,
                                      href: "/portal/warehouse/opname",
                                    },
                                    {
                                      label: "Catat Stok Masuk",
                                      icon: ArrowDownLeft,
                                      href: "/portal/warehouse/movements",
                                    },
                                  ]}
                                />
                              ) : (
                                <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                                  Read-Only ({getBranchLabel(a.branch)})
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <TablePaginationBar
                  totalItems={filteredAlerts.length}
                  page={page}
                  onPageChange={setPage}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* SECTION: MASTER BARANG (SKU) */}
      {section === "master" && (
        <div className="space-y-5">
          <div
            className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-3.5`}
          >
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode SKU atau nama barang..."
                className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <FilterDropdown
                size="md"
                icon={AlertTriangle}
                ariaLabel="Filter status stok"
                value={stockStatusFilter}
                onChange={setStockStatusFilter}
                options={[
                  { value: "ALL", label: "Semua Status", icon: Box },
                  { value: "LOW", label: "Stok Menipis", icon: AlertTriangle },
                  { value: "SAFE", label: "Stok Aman", icon: CheckCircle2 },
                ]}
              />

              <FilterDropdown
                size="md"
                icon={Layers}
                ariaLabel="Filter kategori barang"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: "ALL", label: "Semua Kategori", icon: Layers },
                  { value: "SPAREPART_ASSET", label: CATEGORY_LABELS.SPAREPART_ASSET, icon: Box },
                  { value: "TOOLS_EQUIPMENT", label: CATEGORY_LABELS.TOOLS_EQUIPMENT, icon: Box },
                  { value: "CONSUMABLE", label: CATEGORY_LABELS.CONSUMABLE, icon: Box },
                ]}
              />
            </div>
          </div>

          <div className={`${cardClass} flex flex-col overflow-visible`}>
            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
                  <tr>
                    <th className="px-5 py-3">SKU</th>
                    <th className="px-5 py-3">Nama Barang</th>
                    <th className="px-5 py-3">Kategori</th>
                    <th className="px-5 py-3">Tersedia</th>
                    <th className="px-5 py-3">Terpasang</th>
                    <th className="px-5 py-3">Batas Min</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-10 text-center text-slate-400"
                      >
                        Tidak ada barang yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredItems
                      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                      .map((it) => (
                        <tr key={it.id} className="hover:bg-[#fafbfd]">
                          <td className="px-5 py-3 font-mono font-bold text-[#141c27]">
                            {it.sku}
                          </td>
                          <td className="px-5 py-3">
                            <p className="font-semibold text-[#141c27]">
                              {it.name}
                            </p>
                            <p className="text-[11px] text-[#555d68]">
                              {it.subCategory?.name ?? "Aturan default"}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-[11px] font-medium text-[#555d68]">
                            {CATEGORY_LABELS[it.category]}
                          </td>
                          <td className="px-5 py-3 font-mono font-bold">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] ${it.isLowStock
                                ? "bg-red-50 text-red-600"
                                : "bg-emerald-50 text-emerald-700"
                                }`}
                            >
                              {it.availableStock}
                            </span>
                          </td>
                          <td className="px-5 py-3 font-mono text-[#141c27]">
                            {it.installedStock}
                          </td>
                          <td className="px-5 py-3 font-mono text-[#555d68]">
                            {it.minStockAlert} ({it.minStockPercent}%)
                          </td>
                          <td className="px-5 py-3 text-right">
                            {isSuperAdmin || it.branch === user.branch ? (
                              <RowKebabMenu
                                actions={[
                                  {
                                    label: "Edit Barang",
                                    icon: Pencil,
                                    onClick: () => openEditItem(it),
                                  },
                                  {
                                    label: "Generate Barcode Batang",
                                    icon: Barcode,
                                    href: `/portal/warehouse/units?itemId=${encodeURIComponent(it.id)}&branch=${encodeURIComponent(it.branch ?? "")}`,
                                  },
                                  {
                                    label: "Stock Opname",
                                    icon: ClipboardCheck,
                                    href: "/portal/warehouse/opname",
                                  },
                                  {
                                    label: "Catat Stok Masuk",
                                    icon: ArrowDownLeft,
                                    href: "/portal/warehouse/movements",
                                  },
                                  {
                                    label: "Hapus SKU",
                                    icon: Trash2,
                                    danger: true,
                                    onClick: () => void handleDeleteItem(it),
                                  },
                                ]}
                              />
                            ) : (
                              <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                                Read-Only ({getBranchLabel(it.branch)})
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePaginationBar
              totalItems={filteredItems.length}
              page={page}
              onPageChange={setPage}
            />
          </div>

          <form
            onSubmit={handleCreateSubCategory}
            className={`${cardClass} flex flex-wrap items-end gap-3 p-5`}
          >
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Tambah Sub-Kategori & Aturan Minimum Dinamis
              </label>
              <input
                type="text"
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                placeholder="Contoh: LED Module Outdoor"
                className={inputClass}
              />
            </div>
            <div className="w-36">
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Min Stock (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={newSubPercent}
                onChange={(e) => setNewSubPercent(e.target.value)}
                className={inputClass}
              />
            </div>
            <VisitigaButton type="submit" size="sm" disabled={submitting}>
              Simpan Aturan
            </VisitigaButton>
          </form>
        </div>
      )}

      {/* SECTION: STOCK MOVEMENTS */}
      {section === "movements" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleStockInSubmit}
            className={`${cardClass} space-y-3.5 p-5 lg:col-span-4`}
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ArrowDownLeft className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-[#141c27]">
                Catat Stok Masuk (IN)
              </h2>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Barang / SKU
              </label>
              <select
                value={movItemId}
                onChange={(e) => setMovItemId(e.target.value)}
                className={inputClass}
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} — {it.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Jumlah Masuk
              </label>
              <input
                type="number"
                min={1}
                value={movQty}
                onChange={(e) => setMovQty(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Catatan / No. PO
              </label>
              <input
                type="text"
                value={movNotes}
                onChange={(e) => setMovNotes(e.target.value)}
                placeholder="Contoh: Restock supplier Novastar"
                className={inputClass}
              />
            </div>
            <VisitigaButton
              type="submit"
              disabled={submitting}
              className="w-full"
            >
              Catat Stock In
            </VisitigaButton>
          </form>

          <div className={`${cardClass} flex flex-col overflow-hidden lg:col-span-8`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4e7ec] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#141c27]">
                  Riwayat Mutasi ({filteredMovements.length})
                </span>
                <div className="relative w-44">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari SKU / catatan..."
                    className="h-7 w-full rounded-lg bg-[#eff4ff] pr-2 pl-7 text-[11px] text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <FilterDropdown
                icon={ArrowLeftRight}
                ariaLabel="Filter tipe mutasi"
                value={movementTypeFilter}
                onChange={setMovementTypeFilter}
                options={[
                  { value: "ALL", label: "Semua Tipe", icon: ArrowLeftRight },
                  { value: "IN", label: "IN (Stok Masuk)", icon: ArrowDownLeft },
                  { value: "SERVICE_PART_OUT", label: "SERVICE_PART_OUT", icon: ArrowUpRight },
                  { value: "DAMAGED_OUT", label: "DAMAGED_OUT", icon: AlertTriangle },
                  { value: "WEEKLY_OPNAME", label: "WEEKLY_OPNAME", icon: ClipboardCheck },
                ]}
              />
            </div>
            <div className="flex flex-1 flex-col overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">SKU & Barang</th>
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Petugas & Keterangan</th>
                  </tr>
                </thead>
                {filteredMovements.length > 0 && (
                  <tbody className="divide-y divide-slate-100">
                    {filteredMovements
                      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                      .map((m) => (
                        <tr key={m.id} className="hover:bg-[#fafbfd]">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#555d68]">
                            {new Date(m.createdAt).toLocaleString("id-ID")}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="font-mono font-bold text-[#141c27]">
                              {m.item?.sku}
                            </span>{" "}
                            <span className="text-[#555d68]">{m.item?.name}</span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${m.type === "IN"
                                ? "bg-emerald-50 text-emerald-700"
                                : m.type === "DAMAGED_OUT"
                                  ? "bg-red-50 text-red-700"
                                  : "bg-[#fff4ef] text-[#f25f22]"
                                }`}
                            >
                              {m.type === "IN" ? (
                                <ArrowDownLeft className="h-3 w-3" />
                              ) : (
                                <ArrowUpRight className="h-3 w-3" />
                              )}
                              {m.type}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono font-bold text-[#141c27]">
                            {m.quantity}
                          </td>
                          <td className="px-4 py-2.5 text-[#555d68]">
                            <p className="font-medium text-[#141c27]">
                              {m.notes ?? "—"}
                            </p>
                            <p className="text-[10.5px] text-slate-400">
                              {m.recordedBy?.name ?? "Sistem"}
                              {m.ticket?.title ? ` · Tiket: ${m.ticket.title}` : ""}
                            </p>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                )}
              </table>
              {filteredMovements.length === 0 && (
                <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
                  <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#f8f9ff] text-slate-400">
                    <ArrowLeftRight className="h-4 w-4" />
                  </div>
                  <p className="text-xs font-semibold text-slate-500">
                    Tidak ada mutasi stok yang sesuai filter.
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Catat stok masuk atau ubah filter untuk melihat riwayat mutasi.
                  </p>
                </div>
              )}
            </div>
            <TablePaginationBar
              totalItems={filteredMovements.length}
              page={page}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* SECTION: STOCK OPNAME */}
      {section === "opname" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleOpnameSubmit}
            className={`${cardClass} space-y-4 p-6 lg:col-span-5`}
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Pilih Barang / SKU *
              </label>
              <select
                value={opnameItemId}
                onChange={(e) => setOpnameItemId(e.target.value)}
                className={inputClass}
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} — {it.name} (Sistem: {it.availableStock})
                  </option>
                ))}
              </select>
            </div>

            {selectedOpnameItem && (
              <div className="space-y-1.5 rounded-xl bg-[#f8f9ff] p-3.5 text-xs ring-1 ring-slate-900/[0.04]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-[#555d68]">Stok Sistem:</span>{" "}
                    <strong className="font-mono text-[#141c27]">
                      {selectedOpnameItem.availableStock}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#555d68]">Selisih:</span>{" "}
                    <strong className="font-mono text-[#f25f22]">
                      {Number(physicalCount) - selectedOpnameItem.availableStock}
                    </strong>
                  </div>
                </div>
                <p className="font-mono text-[10.5px] text-[#555d68]">
                  Opname Terakhir:{" "}
                  {selectedOpnameItem.lastOpnameAt
                    ? new Date(selectedOpnameItem.lastOpnameAt).toLocaleString(
                      "id-ID",
                    )
                    : "Belum pernah opname"}
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Jumlah Fisik Aktual *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={physicalCount}
                  onChange={(e) => setPhysicalCount(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Jenis Selisih
                </label>
                <select
                  value={discrepancyType}
                  onChange={(e) =>
                    setDiscrepancyType(
                      e.target.value as "WEEKLY_OPNAME" | "DAMAGED_OUT",
                    )
                  }
                  className={inputClass}
                >
                  <option value="WEEKLY_OPNAME">
                    Hilang / Salah Hitung (WEEKLY_OPNAME)
                  </option>
                  <option value="DAMAGED_OUT">
                    Barang Rusak (DAMAGED_OUT)
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Keterangan Opname
              </label>
              <textarea
                rows={3}
                value={opnameNotes}
                onChange={(e) => setOpnameNotes(e.target.value)}
                placeholder="Catatan hasil pengecekan fisik..."
                className="w-full rounded-lg border border-transparent bg-[#eff4ff] p-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            <VisitigaButton
              type="submit"
              disabled={submitting || !opnameItemId}
              className="w-full"
            >
              Simpan Hasil Stock Opname
            </VisitigaButton>
          </form>

          <div className={`${cardClass} flex flex-col overflow-hidden lg:col-span-7`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4e7ec] px-5 py-3.5">
              <h2 className="text-sm font-bold text-[#141c27]">
                Riwayat Opname & Barang Rusak
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-44">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari SKU / catatan..."
                    className="h-8 w-full rounded-lg bg-[#eff4ff] pr-2.5 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
                <FilterDropdown
                  icon={ClipboardCheck}
                  ariaLabel="Filter tipe opname"
                  value={movementTypeFilter}
                  onChange={setMovementTypeFilter}
                  options={[
                    { value: "ALL", label: "Semua Tipe", icon: ClipboardCheck },
                    { value: "WEEKLY_OPNAME", label: "WEEKLY_OPNAME", icon: ClipboardCheck },
                    { value: "DAMAGED_OUT", label: "DAMAGED_OUT", icon: AlertTriangle },
                  ]}
                />
              </div>
            </div>
            <div className="flex flex-1 flex-col overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Selisih</th>
                    <th className="px-4 py-3">Catatan</th>
                  </tr>
                </thead>
                {filteredOpnameMovements.length > 0 && (
                  <tbody className="divide-y divide-slate-100">
                    {filteredOpnameMovements
                      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                      .map((m) => (
                        <tr key={m.id} className="hover:bg-[#fafbfd]">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#555d68]">
                            {new Date(m.createdAt).toLocaleString("id-ID")}
                          </td>
                          <td className="px-4 py-2.5 font-mono font-bold text-[#141c27]">
                            {m.item?.sku}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[10.5px] font-bold text-[#f25f22]">
                            {m.type}
                          </td>
                          <td className="px-4 py-2.5 font-mono font-bold">
                            {m.quantity}
                          </td>
                          <td className="px-4 py-2.5 text-[#555d68]">
                            {m.notes ?? "—"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                )}
              </table>
              {filteredOpnameMovements.length === 0 && (
                <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
                  <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#f8f9ff] text-slate-400">
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <p className="text-xs font-semibold text-slate-500">
                    Belum ada riwayat opname / kerusakan yang sesuai.
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Hasil pengecekan fisik stok opname yang disimpan akan muncul di sini.
                  </p>
                </div>
              )}
            </div>
            <TablePaginationBar
              totalItems={filteredOpnameMovements.length}
              page={page}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* SECTION: REPORTS & EXPORT */}
      {section === "reports" && (
        <div className="space-y-4">
          <div
            className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4`}
          >
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-[#141c27]">
                Periode Bulan:
              </label>
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="h-9 rounded-lg bg-[#eff4ff] px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Laporan</span>
              </button>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => void handleDownload("excel")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {downloading === "excel"
                    ? "Mengunduh..."
                    : "Unduh Excel (.xlsx)"}
                </span>
              </button>
              <VisitigaButton
                type="button"
                size="sm"
                disabled={downloading !== null}
                onClick={() => void handleDownload("pdf")}
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {downloading === "pdf" ? "Mengunduh..." : "Unduh PDF (.pdf)"}
                </span>
              </VisitigaButton>
            </div>
          </div>

          {report && (() => {
            const totalIn = (report.items ?? []).reduce(
              (acc, it) => acc + (it.monthlyStats?.totalIn ?? 0),
              0,
            );
            const totalServiceOut = (report.items ?? []).reduce(
              (acc, it) => acc + (it.monthlyStats?.totalServiceOut ?? 0),
              0,
            );
            const totalDamagedOut = (report.items ?? []).reduce(
              (acc, it) => acc + (it.monthlyStats?.totalDamagedOut ?? 0),
              0,
            );
            const movementCount =
              report.totals?.movementCount ?? report.movements?.length ?? 0;

            return (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className={`${cardClass} p-4`}>
                    <p className="text-[11px] font-medium text-[#555d68]">
                      Total Masuk (IN)
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-emerald-700">
                      +{totalIn}
                    </p>
                  </div>
                  <div className={`${cardClass} p-4`}>
                    <p className="text-[11px] font-medium text-[#555d68]">
                      Servis Klien (SERVICE_PART_OUT)
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-[#f25f22]">
                      {totalServiceOut}
                    </p>
                  </div>
                  <div className={`${cardClass} p-4`}>
                    <p className="text-[11px] font-medium text-[#555d68]">
                      Barang Rusak (DAMAGED_OUT)
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-red-600">
                      {totalDamagedOut}
                    </p>
                  </div>
                  <div className={`${cardClass} p-4`}>
                    <p className="text-[11px] font-medium text-[#555d68]">
                      Total Transaksi ({report.period?.label ?? reportMonth})
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-[#141c27]">
                      {movementCount}
                    </p>
                  </div>
                </div>

                {(() => {
                  const q = search.trim().toLowerCase();
                  const filteredReportItems = (report.items ?? []).filter((it) => {
                    if (stockStatusFilter === "LOW" && !it.isLowStock)
                      return false;
                    if (stockStatusFilter === "SAFE" && it.isLowStock)
                      return false;
                    if (!q) return true;
                    return (
                      it.sku.toLowerCase().includes(q) ||
                      it.name.toLowerCase().includes(q)
                    );
                  });

                  return (
                    <div className={`${cardClass} flex flex-col overflow-hidden`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4e7ec] px-5 py-3.5">
                        <h2 className="text-sm font-bold text-[#141c27]">
                          Rekapitulasi Posisi Stok & Mutasi Per-SKU (
                          {report.period?.label ?? reportMonth})
                        </h2>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative w-48">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={search}
                              onChange={(e) => setSearch(e.target.value)}
                              placeholder="Cari SKU / barang..."
                              className="h-8 w-full rounded-lg bg-[#eff4ff] pr-2.5 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
                            />
                          </div>
                          <FilterDropdown
                            icon={AlertTriangle}
                            ariaLabel="Filter status stok laporan"
                            value={stockStatusFilter}
                            onChange={setStockStatusFilter}
                            options={[
                              { value: "ALL", label: "Semua Status", icon: Box },
                              { value: "LOW", label: "Stok Menipis", icon: AlertTriangle },
                              { value: "SAFE", label: "Stok Aman", icon: CheckCircle2 },
                            ]}
                          />
                        </div>
                      </div>
                      <div className="flex-1 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
                            <tr>
                              <th className="px-4 py-3">SKU</th>
                              <th className="px-4 py-3">Nama Barang</th>
                              <th className="px-4 py-3">Tersedia</th>
                              <th className="px-4 py-3">Min Alert</th>
                              <th className="px-4 py-3">IN</th>
                              <th className="px-4 py-3">Servis Out</th>
                              <th className="px-4 py-3">Rusak</th>
                              <th className="px-4 py-3">Opname</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredReportItems.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={8}
                                  className="px-4 py-10 text-center text-slate-400"
                                >
                                  Tidak ada data SKU yang sesuai filter.
                                </td>
                              </tr>
                            ) : (
                              filteredReportItems
                                .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                                .map((it) => (
                                  <tr
                                    key={it.id}
                                    className="hover:bg-[#fafbfd]"
                                  >
                                    <td className="px-4 py-2.5 font-mono font-bold text-[#141c27]">
                                      {it.sku}
                                    </td>
                                    <td className="px-4 py-2.5 font-medium text-[#141c27]">
                                      {it.name}
                                    </td>
                                    <td className="px-4 py-2.5 font-mono font-bold">
                                      <span
                                        className={
                                          it.isLowStock
                                            ? "text-red-600"
                                            : "text-emerald-700"
                                        }
                                      >
                                        {it.availableStock}
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5 font-mono text-[#555d68]">
                                      {it.minStockAlert}
                                    </td>
                                    <td className="px-4 py-2.5 font-mono text-emerald-700">
                                      +{it.monthlyStats?.totalIn ?? 0}
                                    </td>
                                    <td className="px-4 py-2.5 font-mono text-[#f25f22]">
                                      {it.monthlyStats?.totalServiceOut ?? 0}
                                    </td>
                                    <td className="px-4 py-2.5 font-mono text-red-600">
                                      {it.monthlyStats?.totalDamagedOut ?? 0}
                                    </td>
                                    <td className="px-4 py-2.5 font-mono text-[#555d68]">
                                      {it.monthlyStats?.netOpname ?? 0}
                                    </td>
                                  </tr>
                                ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      <TablePaginationBar
                        totalItems={filteredReportItems.length}
                        page={page}
                        onPageChange={setPage}
                      />
                    </div>
                  );
                })()}
              </div>
            );
          })()}
        </div>
      )}

      {/* Add/Edit Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveItem}
            className="w-full max-w-md space-y-3.5 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-[#141c27]">
                {editingItem ? "Edit Barang Gudang" : "Tambah SKU Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">SKU *</label>
                <input
                  required
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Kategori *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ItemCategory)}
                  className={inputClass}
                >
                  <option value="SPAREPART_ASSET">SPAREPART_ASSET</option>
                  <option value="TOOLS_EQUIPMENT">TOOLS_EQUIPMENT</option>
                  <option value="CONSUMABLE">CONSUMABLE</option>
                </select>
              </div>
            </div>

            {!editingItem && isSuperAdmin && (
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Cabang Gudang *
                </label>
                <select
                  value={itemBranch}
                  onChange={(e) => setItemBranch(e.target.value as Branch)}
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
              <label className="mb-1 block text-xs font-semibold">
                Nama Barang *
              </label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Sub-Kategori (Aturan Min %)
              </label>
              <select
                value={subCategoryId}
                onChange={(e) => setSubCategoryId(e.target.value)}
                className={inputClass}
              >
                <option value="">-- Default (10%) --</option>
                {subCategories.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name} (Min {sc.minStockPercent}%)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Available Stock
                </label>
                <input
                  type="number"
                  min={0}
                  value={availableStock}
                  onChange={(e) => setAvailableStock(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Installed Stock (Field)
                </label>
                <input
                  type="number"
                  min={0}
                  value={installedStock}
                  onChange={(e) => setInstalledStock(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded-lg border border-[#e4e7ec] px-4 py-2 text-xs font-semibold text-[#555d68]"
              >
                Batal
              </button>
              <VisitigaButton type="submit" size="sm" disabled={submitting}>
                {submitting ? "Menyimpan..." : "Simpan Barang"}
              </VisitigaButton>
            </div>
          </form>
        </div>
      )}
      </div>

      {/* Dedicated Formal A4 Print Document for Warehouse (Reports & Inventory) */}
      <div className="hidden print:block text-slate-900">
        {section === "reports" && report ? (
          <>
            <PrintDocumentHeader
              title="LAPORAN BULANAN INVENTARIS & MUTASI GUDANG"
              subtitle={`Periode Laporan: ${report.period?.label ?? reportMonth}`}
              docNumber={`INV-${reportMonth.replace("-", "")}`}
              branchLabel={
                isSuperAdmin
                  ? branchFilter === "ALL"
                    ? "Semua Cabang"
                    : getBranchLabel(branchFilter)
                  : user.branch
                    ? getBranchLabel(user.branch)
                    : "Bandung (Pusat)"
              }
            />

            <table className="mb-4 w-full border-collapse border border-slate-400 text-[10.5px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                    Total Master SKU
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">
                    {report.totals?.totalSku ?? report.items.length} SKU
                  </td>
                  <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                    Stok Menipis (Alert)
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">
                    {report.totals?.lowStockCount ?? 0} SKU
                  </td>
                  <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                    Total Transaksi Mutasi
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">
                    {report.totals?.movementCount ?? report.movements.length}
                  </td>
                </tr>
              </tbody>
            </table>

            <p className="mb-1.5 text-[11px] font-bold tracking-wide uppercase">
              1. Rekapitulasi Posisi Stok &amp; Mutasi Per-SKU
            </p>
            <table className="w-full border-collapse border border-slate-400 text-[10px]">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="w-8 border border-slate-300 px-2 py-1.5 text-center">
                    No
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5">SKU</th>
                  <th className="border border-slate-300 px-2 py-1.5">
                    Nama Barang
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Tersedia
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Min Alert
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Status
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    IN
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Servis
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Rusak
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Opname
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="border border-slate-300 px-2 py-1 text-center">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 font-mono">
                      {it.sku}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 font-semibold">
                      {it.name}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono font-bold">
                      {it.availableStock}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      {it.minStockAlert}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono font-bold">
                      {it.isLowStock ? "MENIPIS" : "AMAN"}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      +{it.monthlyStats?.totalIn ?? 0}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      -{it.monthlyStats?.totalServiceOut ?? 0}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      -{it.monthlyStats?.totalDamagedOut ?? 0}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      {it.monthlyStats?.netOpname ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="mt-5 mb-1.5 text-[11px] font-bold tracking-wide uppercase">
              2. Riwayat Mutasi Barang Periode Ini
            </p>
            <table className="w-full border-collapse border border-slate-400 text-[10px]">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="w-28 border border-slate-300 px-2 py-1.5">
                    Tanggal
                  </th>
                  <th className="w-28 border border-slate-300 px-2 py-1.5">
                    Tipe
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5">
                    Barang
                  </th>
                  <th className="w-14 border border-slate-300 px-2 py-1.5 text-center">
                    Qty
                  </th>
                  <th className="w-28 border border-slate-300 px-2 py-1.5">
                    Petugas
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5">
                    Catatan
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.movements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="border border-slate-300 px-3 py-2 text-center text-slate-500"
                    >
                      Belum ada catatan mutasi stok pada periode ini.
                    </td>
                  </tr>
                ) : (
                  report.movements.map((mv) => (
                    <tr key={mv.id}>
                      <td className="border border-slate-300 px-2 py-1 font-mono">
                        {new Date(mv.createdAt).toLocaleDateString("id-ID")}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-mono font-bold">
                        {mv.type}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">
                        {mv.item?.sku} — {mv.item?.name}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono font-bold">
                        {mv.quantity}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">
                        {mv.recordedBy?.name ?? "Sistem"}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">
                        {mv.notes ?? "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <PrintSignatureGrid
              locationDateText={`Dicetak pada ${new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}`}
              signers={[
                {
                  roleLabel: "Kepala / Staf Gudang",
                  nameLabel: user.name,
                  titleLabel: user.branch
                    ? `Gudang ${getBranchLabel(user.branch)}`
                    : "Divisi Gudang",
                },
                {
                  roleLabel: "Mengetahui Manajemen",
                  titleLabel: "PT Visi Tiga Media",
                },
              ]}
            />
          </>
        ) : (
          <>
            <PrintDocumentHeader
              title="DAFTAR INVENTARIS & STOK GUDANG"
              subtitle="Rekapitulasi Master Barang & Status Peringatan Minimum Stok"
              docNumber="INV-STOCK-LIST"
              branchLabel={
                isSuperAdmin
                  ? branchFilter === "ALL"
                    ? "Semua Cabang"
                    : getBranchLabel(branchFilter)
                  : user.branch
                    ? getBranchLabel(user.branch)
                    : "Bandung (Pusat)"
              }
            />
            <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="w-8 border border-slate-300 px-2 py-1.5 text-center">
                    No
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5">SKU</th>
                  <th className="border border-slate-300 px-2 py-1.5">
                    Nama Barang
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5">
                    Kategori
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Tersedia
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Terpasang
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Min Alert
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="border border-slate-300 px-2 py-1 text-center">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 font-mono">
                      {it.sku}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 font-semibold">
                      {it.name}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">
                      {it.category}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono font-bold">
                      {it.availableStock}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      {it.installedStock}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      {it.minStockAlert}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono font-bold">
                      {it.isLowStock ? "MENIPIS" : "AMAN"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PrintSignatureGrid
              locationDateText={`Dicetak pada ${new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}`}
              signers={[
                {
                  roleLabel: "Kepala / Staf Gudang",
                  nameLabel: user.name,
                  titleLabel: user.branch
                    ? `Gudang ${getBranchLabel(user.branch)}`
                    : "Divisi Gudang",
                },
                {
                  roleLabel: "Mengetahui Manajemen",
                  titleLabel: "PT Visi Tiga Media",
                },
              ]}
            />
          </>
        )}
      </div>
    </>
  );
}
