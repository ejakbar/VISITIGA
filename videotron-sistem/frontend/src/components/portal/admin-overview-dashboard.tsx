"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  FileText,
  Globe,
  LayoutGrid,
  Monitor,
  RefreshCw,
  Ticket,
  Users,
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
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import {
  fetchNocSummary,
  fetchServiceOrders,
  fetchTickets,
  fetchWarehouseAlerts,
  fetchWarehouseItems,
  fetchWarehouseMovements,
  type InventoryItemDto,
  type NocSummaryDto,
  type ServiceOrderDto,
  type StockMovementDto,
  type TicketDto,
} from "@/lib/portal-api";

type DomainTab = "overview" | "service" | "noc" | "warehouse";

const cardClass =
  "rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

export function AdminOverviewDashboard() {
  const { user, lastEvent } = usePortalContext();

  const [orders, setOrders] = useState<ServiceOrderDto[]>([]);
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [nocSummary, setNocSummary] = useState<NocSummaryDto | null>(null);
  const [warehouseItems, setWarehouseItems] = useState<InventoryItemDto[]>([]);
  const [lowStockItems, setLowStockItems] = useState<InventoryItemDto[]>([]);
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [domainTab, setDomainTab] = useState<DomainTab>("overview");
  const [filterTab, setFilterTab] = useState<
    "all" | "approvals" | "tickets" | "stock"
  >("all");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchServiceOrders().then(setOrders).catch(() => setOrders([])),
        fetchTickets().then(setTickets).catch(() => setTickets([])),
        fetchNocSummary()
          .then(setNocSummary)
          .catch(() => setNocSummary(null)),
        fetchWarehouseItems()
          .then(setWarehouseItems)
          .catch(() => setWarehouseItems([])),
        fetchWarehouseAlerts()
          .then(setLowStockItems)
          .catch(() => setLowStockItems([])),
        fetchWarehouseMovements()
          .then(setMovements)
          .catch(() => setMovements([])),
      ]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (lastEvent) {
      void loadOverview();
    }
  }, [lastEvent, loadOverview]);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === "PENDING"),
    [orders],
  );
  const activeTickets = useMemo(
    () => tickets.filter((t) => t.status !== "RESOLVED"),
    [tickets],
  );
  const resolvedTickets = useMemo(
    () => tickets.filter((t) => t.status === "RESOLVED"),
    [tickets],
  );

  const serviceOrderSegments = useMemo<ChartSegment[]>(() => {
    const pending = orders.filter((o) => o.status === "PENDING").length;
    const approved = orders.filter((o) => o.status === "APPROVED").length;
    const completed = orders.filter((o) => o.status === "COMPLETED").length;
    const rejected = orders.filter((o) => o.status === "REJECTED").length;
    return [
      { label: "PENDING", value: pending, color: "#f59e0b" },
      { label: "APPROVED", value: approved, color: "#3b82f6" },
      { label: "COMPLETED", value: completed, color: "#10b981" },
      { label: "REJECTED", value: rejected, color: "#ef4444" },
    ];
  }, [orders]);

  const ticketStatusSegments = useMemo<ChartSegment[]>(() => {
    const open = tickets.filter((t) => t.status === "OPEN").length;
    const inProgress = tickets.filter((t) => t.status === "IN_PROGRESS").length;
    const resolved = tickets.filter((t) => t.status === "RESOLVED").length;
    return [
      { label: "OPEN", value: open, color: "#ef4444" },
      { label: "IN_PROGRESS", value: inProgress, color: "#f25f22" },
      { label: "RESOLVED", value: resolved, color: "#10b981" },
    ];
  }, [tickets]);

  const nocHealthSegments = useMemo<ChartSegment[]>(() => {
    const total = nocSummary?.totalSites ?? 0;
    const attention = nocSummary?.attentionSites ?? 0;
    const normal = Math.max(0, total - attention);
    return [
      { label: "NORMAL", value: normal, color: "#10b981" },
      { label: "NEEDS_ATTENTION", value: attention, color: "#ef4444" },
    ];
  }, [nocSummary]);

  const ticketTypeSegments = useMemo<ChartSegment[]>(() => {
    const noc = tickets.filter((t) => t.type === "NOC_INTERNAL").length;
    const client = tickets.filter((t) => t.type === "CLIENT_SERVICE").length;
    return [
      {
        label: "Gangguan NOC Internal",
        value: noc,
        color: "#f25f22",
        hint: "Pemeliharaan & gangguan titik videotron",
      },
      {
        label: "Tiket Servis Klien",
        value: client,
        color: "#3b82f6",
        hint: "Order servis lapangan & penggantian sparepart",
      },
    ];
  }, [tickets]);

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
      delta: stockIn - stockOut,
    };
  }, [movements]);

  const needsActionItems = useMemo(() => {
    const list: Array<{
      id: string;
      kind: "approvals" | "tickets" | "stock";
      code: string;
      title: string;
      badge: string;
      badgeTone: "amber" | "red" | "orange";
      subtitle: string;
      href: string;
      actionLabel: string;
    }> = [];

    for (const o of pendingOrders.slice(0, 4)) {
      list.push({
        id: `req-${o.id}`,
        kind: "approvals",
        code: `REQ-${o.id.slice(0, 6).toUpperCase()}`,
        title: o.issueDescription.slice(0, 56),
        badge: "PENDING",
        badgeTone: "amber",
        subtitle: `Lokasi: ${o.location} · Oleh ${o.companyName ?? o.clientName}`,
        href: "/portal/service-requests",
        actionLabel: "Review",
      });
    }

    for (const t of activeTickets.slice(0, 4)) {
      list.push({
        id: `tkt-${t.id}`,
        kind: "tickets",
        code: `TKT-${t.id.slice(0, 6).toUpperCase()}`,
        title: t.title,
        badge: t.status,
        badgeTone: t.status === "OPEN" ? "red" : "orange",
        subtitle: `${t.site?.name ?? t.serviceOrder?.location ?? "Lapangan"} · PIC: ${t.pic?.name ?? "Belum ditugaskan"}`,
        href: `/portal/tickets/${t.id}`,
        actionLabel: "Buka Tiket",
      });
    }

    for (const item of lowStockItems.slice(0, 4)) {
      list.push({
        id: `inv-${item.id}`,
        kind: "stock",
        code: item.sku,
        title: item.name,
        badge: `SISA ${item.availableStock} / MIN ${item.minStockAlert}`,
        badgeTone: "orange",
        subtitle: `Terpasang: ${item.installedStock} (${item.minStockPercent}% buffer)`,
        href: "/portal/warehouse",
        actionLabel: "Restock",
      });
    }

    if (filterTab === "all") return list;
    return list.filter((i) => i.kind === filterTab);
  }, [pendingOrders, activeTickets, lowStockItems, filterTab]);

  const totalAvailableUnits = warehouseItems.reduce(
    (acc, i) => acc + i.availableStock,
    0,
  );

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Dashboard Super Admin — {user.name}
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Ringkasan performa layanan servis, pemantauan NOC videotron, dan
            inventaris gudang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/portal/users"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
          >
            <Users className="h-3.5 w-3.5" />
            <span>Kelola Staf</span>
          </Link>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/portal/service-requests"
          className={`group ${cardClass} transition-shadow hover:shadow-md`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#555d68]">
              Pengajuan Servis
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <FileText className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {pendingOrders.length}
            </span>
            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
              PENDING
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#555d68]">
            <span>Dari {orders.length} total pengajuan</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/tickets"
          className={`group ${cardClass} transition-shadow hover:shadow-md`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#555d68]">
              Tiket Kerja Aktif
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
              <Ticket className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {activeTickets.length}
            </span>
            <span className="rounded bg-[#fff4ef] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f25f22]">
              OPEN / IN_PROGRESS
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#555d68]">
            <span>{resolvedTickets.length} tiket telah selesai</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/noc"
          className={`group ${cardClass} transition-shadow hover:shadow-md`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#555d68]">
              Jaringan Site NOC
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Monitor className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {nocSummary?.normalSites ?? 0}
              <span className="text-sm font-semibold text-slate-400">
                /{nocSummary?.totalSites ?? 0}
              </span>
            </span>
            {(nocSummary?.attentionSites ?? 0) > 0 ? (
              <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-700">
                {nocSummary?.attentionSites} GANGGUAN
              </span>
            ) : (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                SEMUA NORMAL
              </span>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#555d68]">
            <span>Peta GIS & CCTV real-time</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/warehouse"
          className={`group ${cardClass} transition-shadow hover:shadow-md`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#555d68]">
              Inventaris & Low Stock
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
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
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-[#555d68]">
            <span>
              {warehouseItems.length} SKU · {totalAvailableUnits} unit siap
            </span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>
      </div>

      {/* Domain Switcher & Diagrams */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "overview", label: "Ringkasan Utama", icon: LayoutGrid },
                { id: "service", label: "Admin & Servis", icon: Globe },
                { id: "noc", label: "NOC Videotron", icon: Monitor },
                { id: "warehouse", label: "Gudang & Stok", icon: Warehouse },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = domainTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDomainTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${active
                    ? "bg-[#f25f22] text-white shadow-xs"
                    : "bg-[#f8f9ff] text-[#555d68] hover:text-[#141c27]"
                    }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
            {domainTab === "service" && (
              <>
                <Link
                  href="/portal/cms"
                  className="text-[#f25f22] hover:underline"
                >
                  Buka CMS →
                </Link>
                <span className="text-slate-300">|</span>
                <Link
                  href="/portal/service-requests"
                  className="text-[#141c27] hover:text-[#f25f22]"
                >
                  Pengajuan Servis →
                </Link>
              </>
            )}
            {domainTab === "noc" && (
              <>
                <Link
                  href="/portal/noc"
                  className="text-[#f25f22] hover:underline"
                >
                  Peta Indonesia NOC →
                </Link>
                <span className="text-slate-300">|</span>
                <Link
                  href="/portal/noc/sites"
                  className="text-[#141c27] hover:text-[#f25f22]"
                >
                  Daftar Site →
                </Link>
              </>
            )}
            {domainTab === "warehouse" && (
              <>
                <Link
                  href="/portal/warehouse/master"
                  className="text-[#f25f22] hover:underline"
                >
                  Master SKU →
                </Link>
                <span className="text-slate-300">|</span>
                <Link
                  href="/portal/warehouse/movements"
                  className="text-[#141c27] hover:text-[#f25f22]"
                >
                  Mutasi Stok →
                </Link>
              </>
            )}
          </div>
        </div>

        {domainTab === "overview" && (
          <div className="grid gap-5 lg:grid-cols-3">
            <DonutChartCard
              title="Distribusi Status Tiket"
              subtitle="Perbandingan tiket servis & NOC"
              centerLabel="Tiket"
              segments={ticketStatusSegments}
              emptyText="Belum ada tiket tercatat."
            />
            <DonutChartCard
              title="Kesehatan Jaringan NOC"
              subtitle="Status operasional titik videotron"
              centerLabel="Site"
              segments={nocHealthSegments}
              emptyText="Belum ada titik NOC terdaftar."
            />
            <DualBarTrendCard
              title="Tren Mutasi Stok (7 Hari)"
              subtitle="Volume stok masuk vs keluar"
              points={movementTrend7Days}
              primaryLabel="Masuk"
              secondaryLabel="Keluar"
            />
          </div>
        )}

        {domainTab === "service" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <DonutChartCard
              title="Status Pengajuan Servis"
              subtitle="Proporsi approval & penyelesaian order servis"
              centerLabel="Order"
              segments={serviceOrderSegments}
              emptyText="Belum ada pengajuan servis tercatat."
            />
            <DonutChartCard
              title="Distribusi Status Tiket"
              subtitle="Perbandingan tiket OPEN, IN_PROGRESS, dan RESOLVED"
              centerLabel="Tiket"
              segments={ticketStatusSegments}
              emptyText="Belum ada tiket tercatat."
            />
          </div>
        )}

        {domainTab === "noc" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <DonutChartCard
              title="Kesehatan Jaringan NOC"
              subtitle="Status operasional titik videotron"
              centerLabel="Site"
              segments={nocHealthSegments}
              emptyText="Belum ada titik NOC terdaftar."
            />
            <HorizontalBarChartCard
              title="Komposisi Tipe Tiket"
              subtitle="Perbandingan gangguan NOC internal & servis klien"
              items={ticketTypeSegments}
              unit="tiket"
              emptyText="Belum ada tiket kerja tercatat."
            />
          </div>
        )}

        {domainTab === "warehouse" && (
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
        )}
      </div>

      {/* Bottom Split: Needs Action + Recent Activities */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)] lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#141c27]">
                Perlu Tindakan / Needs Action
              </h2>
              <span className="rounded-full bg-[#fff4ef] px-2 py-0.5 font-mono text-[11px] font-bold text-[#f25f22]">
                {needsActionItems.length} items
              </span>
            </div>

            <FilterDropdown
              ariaLabel="Filter antrean tindakan"
              value={filterTab}
              onChange={setFilterTab}
              options={[
                { value: "all", label: "Semua Kategori" },
                { value: "approvals", label: "Approvals", icon: FileText },
                { value: "tickets", label: "Tickets", icon: Ticket },
                { value: "stock", label: "Low Stock", icon: Box },
              ]}
            />
          </div>

          {needsActionItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
              Tidak ada antrean tindakan mendesak saat ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {needsActionItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.badgeTone === "red"
                        ? "bg-red-50 text-red-600"
                        : item.badgeTone === "amber"
                          ? "bg-amber-50 text-amber-600"
                          : "bg-orange-50 text-[#f25f22]"
                        }`}
                    >
                      {item.kind === "stock" ? (
                        <Box className="h-4 w-4" />
                      ) : item.kind === "tickets" ? (
                        <AlertTriangle className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#141c27]">
                          {item.code}
                        </span>
                        <span className="truncate text-xs font-semibold text-[#141c27]">
                          {item.title}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${item.badgeTone === "red"
                            ? "bg-red-100 text-red-700"
                            : item.badgeTone === "amber"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-orange-100 text-[#f25f22]"
                            }`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11.5px] text-slate-500">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={item.href}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                  >
                    {item.actionLabel}
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)] lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#141c27]">
              Aktivitas Terbaru
            </h2>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>

          {movements.length === 0 && tickets.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-8 text-center text-xs text-slate-400">
              Belum ada aktivitas tercatat.
            </div>
          ) : (
            <div className="flex-1 space-y-3.5">
              {movements.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-start gap-2.5 text-xs">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${m.type === "IN"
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
