"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Box,
  MapPin,
  Plus,
  Warehouse,
} from "lucide-react";
import {
  DonutChartCard,
  DualBarTrendCard,
  HorizontalBarChartCard,
  type ChartSegment,
  type DailySeriesPoint,
} from "@/components/portal/dashboard-charts";
import { usePortalContext } from "@/components/portal/portal-shell";
import {
  fetchWarehouseAlerts,
  fetchWarehouseItems,
  fetchWarehouseMovements,
  type InventoryItemDto,
  type StockMovementDto,
} from "@/lib/portal-api";

export function WarehouseOverviewDashboard() {
  const { user, lastEvent, getBranchLabel } = usePortalContext();
  const activeBranch =
    user.role === "SUPER_ADMIN" ? undefined : (user.branch ?? undefined);

  const [warehouseItems, setWarehouseItems] = useState<InventoryItemDto[]>([]);
  const [lowStockItems, setLowStockItems] = useState<InventoryItemDto[]>([]);
  const [movements, setMovements] = useState<StockMovementDto[]>([]);

  const loadData = useCallback(async () => {
    await Promise.all([
      fetchWarehouseItems(activeBranch ? { branch: activeBranch } : undefined)
        .then(setWarehouseItems)
        .catch(() => setWarehouseItems([])),
      fetchWarehouseAlerts(activeBranch)
        .then(setLowStockItems)
        .catch(() => setLowStockItems([])),
      fetchWarehouseMovements(
        activeBranch ? { branch: activeBranch } : undefined,
      )
        .then(setMovements)
        .catch(() => setMovements([])),
    ]);
  }, [activeBranch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent) {
      void loadData();
    }
  }, [lastEvent, loadData]);

  const movementStats = useMemo(() => {
    let stockIn = 0;
    let stockOut = 0;
    for (const m of movements) {
      if (m.type === "IN") stockIn += Math.abs(m.quantity);
      else stockOut += Math.abs(m.quantity);
    }
    return {
      stockIn,
      stockOut,
      total: stockIn + stockOut,
      delta: stockIn - stockOut,
    };
  }, [movements]);

  const warehouseCategorySegments = useMemo<ChartSegment[]>(() => {
    const categories = [
      { key: "SPAREPART_ASSET", label: "Suku Cadang & Aset", color: "#f25f22" },
      { key: "TOOLS_EQUIPMENT", label: "Perkakas & Alat", color: "#3b82f6" },
      { key: "CONSUMABLE", label: "Bahan Habis Pakai", color: "#10b981" },
    ] as const;

    return categories.map((cat) => {
      const matched = warehouseItems.filter((i) => i.category === cat.key);
      const totalUnits = matched.reduce((acc, i) => acc + i.availableStock, 0);
      return {
        label: cat.label,
        value: totalUnits,
        color: cat.color,
        hint: `${matched.length} SKU terdaftar`,
      };
    });
  }, [warehouseItems]);

  const warehouseHealthSegments = useMemo<ChartSegment[]>(() => {
    const low = warehouseItems.filter((i) => i.isLowStock).length;
    const safe = Math.max(0, warehouseItems.length - low);
    return [
      { label: "Stok Aman", value: safe, color: "#10b981" },
      { label: "Di Bawah Min", value: low, color: "#f25f22" },
    ];
  }, [warehouseItems]);

  const movementTrend7Days = useMemo<DailySeriesPoint[]>(() => {
    const dayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const today = new Date();
    const buckets: Array<{
      dateKey: string;
      label: string;
      primary: number;
      secondary: number;
    }> = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const dateKey = d.toISOString().slice(0, 10);
      buckets.push({
        dateKey,
        label: dayNames[d.getDay()],
        primary: 0,
        secondary: 0,
      });
    }

    const bucketMap = new Map(buckets.map((b) => [b.dateKey, b]));
    for (const m of movements) {
      const key = new Date(m.createdAt).toISOString().slice(0, 10);
      const bucket = bucketMap.get(key);
      if (!bucket) continue;
      if (m.type === "IN") bucket.primary += Math.abs(m.quantity);
      else bucket.secondary += Math.abs(m.quantity);
    }

    return buckets.map(({ label, primary, secondary }) => ({
      label,
      primary,
      secondary,
    }));
  }, [movements]);

  const totalAvailable = warehouseItems.reduce(
    (acc, i) => acc + i.availableStock,
    0,
  );
  const totalInstalled = warehouseItems.reduce(
    (acc, i) => acc + i.installedStock,
    0,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
              Dashboard Gudang — {user.name}
            </h1>
            {activeBranch && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4ef] px-2.5 py-0.5 text-[11px] font-bold text-[#f25f22]">
                <MapPin className="h-3 w-3" />
                <span>Gudang {getBranchLabel(activeBranch)}</span>
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#555d68]">
            {activeBranch
              ? `Ringkasan inventaris SKU, mutasi stok, dan peringatan batas minimum di Gudang ${getBranchLabel(activeBranch)}.`
              : "Ringkasan inventaris SKU, mutasi stok, dan peringatan batas minimum dinamis."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/portal/warehouse/movements"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#f25f22] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#dc4f14]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Catat Stok Masuk</span>
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/portal/warehouse/master"
          className="group rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Master SKU
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eff4ff] text-[#141c27]">
              <Box className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {warehouseItems.length}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#141c27]">
              TERDAFTAR
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>Kelola katalog & batas min</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/warehouse/movements"
          className="group rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Stok Tersedia di Gudang
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Warehouse className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {totalAvailable}
            </span>
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
              UNIT SIAP
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>Catat stok masuk & mutasi</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/warehouse/opname"
          className="group rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Terpasang di Lapangan
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {totalInstalled}
            </span>
            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
              INSTALLED
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>Dasar hitung minimum stok</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/warehouse"
          className="group rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Low Stock Alerts
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 text-[#f25f22]">
              <Warehouse className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {lowStockItems.length}
            </span>
            <span className="rounded bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f25f22]">
              BELOW MIN
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>Berdasarkan batas dinamis installedStock</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>
      </div>

      {/* 3 Data Diagrams */}
      <div className="grid gap-5 lg:grid-cols-3">
        <HorizontalBarChartCard
          title="Stok Tersedia per Kategori"
          subtitle="Distribusi unit siap pakai di gudang"
          items={warehouseCategorySegments}
          unit="unit"
          emptyText="Belum ada stok SKU terdaftar."
        />
        <DonutChartCard
          title="Kesehatan Stok SKU"
          subtitle="Kepatuhan batas minimum dinamis"
          centerLabel="SKU"
          segments={warehouseHealthSegments}
          emptyText="Belum ada data SKU."
        />
        <DualBarTrendCard
          title="Tren Mutasi Stok (7 Hari)"
          subtitle="Volume stok masuk vs keluar"
          points={movementTrend7Days}
          primaryLabel="Masuk"
          secondaryLabel="Keluar"
        />
      </div>

      {/* Split: Low Stock Queue + Recent Movements */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#141c27]">
                Perlu Restock / Low Stock
              </h2>
              <span className="rounded-full bg-[#fff4ef] px-2 py-0.5 font-mono text-[11px] font-bold text-[#f25f22]">
                {lowStockItems.length} SKU
              </span>
            </div>
            <Link
              href="/portal/warehouse"
              className="text-xs font-semibold text-[#f25f22] hover:underline"
            >
              Ringkasan Gudang →
            </Link>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
              Seluruh stok SKU berada di atas batas minimum dinamis.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockItems.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#f25f22]">
                      <Box className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#141c27]">
                        <span className="font-mono font-bold">{item.sku}</span>{" "}
                        — {item.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Tersedia: <strong>{item.availableStock}</strong> · Min:{" "}
                        <strong>{item.minStockAlert}</strong> ({item.minStockPercent}% dari{" "}
                        {item.installedStock} terpasang)
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/portal/warehouse/movements"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                  >
                    Restock
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#141c27]">
              Aktivitas Mutasi Terbaru
            </h2>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>

          {movements.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Belum ada aktivitas mutasi stok tercatat.
            </p>
          ) : (
            <div className="space-y-3.5">
              {movements.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-start gap-2.5 text-xs">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                      m.type === "IN"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-[#fff4ef] text-[#f25f22]"
                    }`}
                  >
                    {m.type === "IN" ? "IN" : "OUT"}
                  </span>
                  <div className="min-w-0">
                    <p className="text-slate-700">
                      <span className="font-semibold text-[#141c27]">
                        {m.recordedBy?.name ?? "Sistem"}
                      </span>{" "}
                      mencatat <strong>{m.type}</strong> ({m.quantity}) untuk{" "}
                      <span className="font-mono font-semibold">
                        {m.item?.sku ?? "SKU"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {new Date(m.createdAt).toLocaleString("id-ID")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
            <div>
              <p className="font-mono text-[10px] text-slate-400">MASUK</p>
              <p className="text-sm font-extrabold text-emerald-600">
                +{movementStats.stockIn}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] text-slate-400">KELUAR</p>
              <p className="text-sm font-extrabold text-[#f25f22]">
                -{movementStats.stockOut}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] text-slate-400">NETTO</p>
              <p className="text-sm font-extrabold text-[#141c27]">
                {movementStats.delta >= 0
                  ? `+${movementStats.delta}`
                  : movementStats.delta}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
