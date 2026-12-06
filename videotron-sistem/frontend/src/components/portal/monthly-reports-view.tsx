"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileBarChart2,
  FileText,
  Printer,
  RefreshCw,
  Search,
  Ticket,
  Warehouse,
} from "lucide-react";
import { usePortalContext } from "@/components/portal/portal-shell";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  downloadExecutiveReportFile,
  fetchExecutiveMonthlyReport,
  type ExecutiveMonthlyReportDto,
} from "@/lib/portal-api";

function getCurrentMonthInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatRupiah(value?: number | null): string {
  if (!value || !Number.isFinite(value)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

const ORDER_STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
  APPROVED: "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
  REJECTED: "bg-red-50 text-red-700 ring-1 ring-red-200/70",
};

const TICKET_STATUS_STYLE: Record<string, string> = {
  OPEN: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
  IN_PROGRESS: "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70",
  RESOLVED: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
};

const VERIFY_STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-slate-100 text-slate-600",
  VERIFIED: "bg-emerald-50 text-emerald-700",
  NEEDS_REVISION: "bg-red-50 text-red-700",
};

const TAB_LABEL_MAP: Record<ReportTab, string> = {
  orders: "Pengajuan Servis Klien",
  tickets: "Tiket Servis & NOC",
  movements: "Mutasi Stok Gudang",
};

type ReportTab = "orders" | "tickets" | "movements";

export function MonthlyReportsView() {
  const { user, branchOptions, getBranchLabel, lastEvent } = usePortalContext();

  const [reportMonth, setReportMonth] = useState(getCurrentMonthInput);
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [activeTab, setActiveTab] = useState<ReportTab>("orders");
  const [search, setSearch] = useState("");

  const [report, setReport] = useState<ExecutiveMonthlyReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<"excel" | "pdf" | null>(null);

  const fetchLatestReport = useCallback(async () => {
    const data = await fetchExecutiveMonthlyReport(
      reportMonth,
      branchFilter === "ALL" ? undefined : branchFilter,
    );
    return data;
  }, [reportMonth, branchFilter]);

  const handleManualRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLatestReport();
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data laporan bulanan.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void fetchLatestReport()
      .then((data) => {
        if (!active) return;
        setReport(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat data laporan bulanan.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchLatestReport]);

  useEffect(() => {
    if (!lastEvent) return;
    if (
      lastEvent.event.includes("serviceOrder") ||
      lastEvent.event.includes("ticket") ||
      lastEvent.event.includes("warehouse") ||
      lastEvent.event.includes("noc")
    ) {
      let active = true;
      void fetchLatestReport()
        .then((data) => {
          if (!active) return;
          setReport(data);
          setError(null);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }
  }, [lastEvent, fetchLatestReport]);

  const handleDownload = async (format: "excel" | "pdf") => {
    setDownloading(format);
    setError(null);
    try {
      await downloadExecutiveReportFile(
        format,
        reportMonth,
        branchFilter === "ALL" ? undefined : branchFilter,
        activeTab,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Gagal mengunduh file ${format.toUpperCase()}.`,
      );
    } finally {
      setDownloading(null);
    }
  };

  const filteredOrders = useMemo(() => {
    const list = report?.serviceOrders ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (o) =>
        o.clientName.toLowerCase().includes(q) ||
        (o.companyName ?? "").toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q) ||
        o.issueDescription.toLowerCase().includes(q),
    );
  }, [report, search]);

  const filteredTickets = useMemo(() => {
    const list = report?.tickets ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.branch.toLowerCase().includes(q) ||
        (t.pic?.name ?? "").toLowerCase().includes(q) ||
        (t.site?.name ?? "").toLowerCase().includes(q),
    );
  }, [report, search]);

  const filteredMovements = useMemo(() => {
    const list = report?.movements ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.item.sku.toLowerCase().includes(q) ||
        m.item.name.toLowerCase().includes(q) ||
        m.item.branch.toLowerCase().includes(q) ||
        (m.notes ?? "").toLowerCase().includes(q),
    );
  }, [report, search]);

  const cardClass =
    "rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

  return (
    <div className="space-y-5">
      {/* Toolbar Periode, Cabang, & Ekspor */}
      <div
        className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4 print:hidden`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-[#141c27]">
              Periode:
            </label>
            <input
              type="month"
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              className="h-9 rounded-xl bg-[#eff4ff] px-3 text-xs font-medium text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-[#141c27]">
              Cabang:
            </label>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="h-9 rounded-xl bg-[#eff4ff] px-3 text-xs font-medium text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
            >
              <option value="ALL">Semua Cabang</option>
              {branchOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={loading}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-[#141c27] hover:bg-slate-200 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Muat Ulang</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-[#fff4ef] px-2.5 py-1 text-[11px] font-semibold text-[#f25f22]">
            Kelompok: {TAB_LABEL_MAP[activeTab]}
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak</span>
          </button>
          <button
            type="button"
            disabled={downloading !== null || loading}
            onClick={() => void handleDownload("excel")}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {downloading === "excel" ? "Mengunduh..." : "Unduh Excel (.xlsx)"}
            </span>
          </button>
          <VisitigaButton
            type="button"
            size="sm"
            disabled={downloading !== null || loading}
            onClick={() => void handleDownload("pdf")}
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {downloading === "pdf" ? "Mengunduh..." : "Unduh PDF (.pdf)"}
            </span>
          </VisitigaButton>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 print:hidden">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Ringkasan Eksekutif */}
      {report && (
        <div className="space-y-5 print:hidden">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className={`${cardClass} p-4`}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#555d68]">
                  Pengajuan Servis Klien
                </p>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#fff4ef] text-[#f25f22]">
                  <FileText className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#141c27]">
                {report.summary.serviceOrders.total}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                Estimasi:{" "}
                {formatRupiah(
                  report.summary.serviceOrders.totalEstimatedRevenue,
                )}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-medium text-[#555d68]">
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">
                  Pending: {report.summary.serviceOrders.pending}
                </span>
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700">
                  Proses: {report.summary.serviceOrders.approved}
                </span>
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                  Selesai: {report.summary.serviceOrders.completed}
                </span>
              </div>
            </div>

            <div className={`${cardClass} p-4`}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#555d68]">
                  Tiket Servis &amp; NOC
                </p>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Ticket className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#141c27]">
                {report.summary.tickets.resolved}
                <span className="text-sm font-semibold text-[#555d68]">
                  {" "}
                  / {report.summary.tickets.total} selesai
                </span>
              </p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                Terverifikasi: {report.summary.tickets.verified} tiket
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-medium">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                  Open: {report.summary.tickets.open}
                </span>
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700">
                  Progress: {report.summary.tickets.inProgress}
                </span>
                <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-700">
                  Revisi: {report.summary.tickets.needsRevision}
                </span>
              </div>
            </div>

            <div className={`${cardClass} p-4`}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#555d68]">
                  Status Site NOC
                </p>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Activity className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#141c27]">
                {report.summary.noc.normalSites}
                <span className="text-sm font-semibold text-[#555d68]">
                  {" "}
                  / {report.summary.noc.totalSites} normal
                </span>
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#555d68]">
                Site terverifikasi:{" "}
                <strong className="text-[#141c27]">
                  {report.summary.noc.verifiedSites}
                </strong>
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-[10px] font-medium">
                {report.summary.noc.attentionSites > 0 ? (
                  <span className="rounded bg-red-50 px-2 py-0.5 text-red-700">
                    Perlu Perhatian: {report.summary.noc.attentionSites} site
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" /> Seluruh site optimal
                  </span>
                )}
              </div>
            </div>

            <div className={`${cardClass} p-4`}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#555d68]">
                  Mutasi Gudang ({report.period.label})
                </p>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-[#141c27]">
                  <Warehouse className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#141c27]">
                {report.summary.warehouse.movementCount}
                <span className="text-sm font-semibold text-[#555d68]">
                  {" "}
                  transaksi
                </span>
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#555d68]">
                Masuk:{" "}
                <strong className="text-emerald-700">
                  +{report.summary.warehouse.totalIn}
                </strong>{" "}
                · Keluar Servis:{" "}
                <strong className="text-[#f25f22]">
                  -{report.summary.warehouse.totalServiceOut}
                </strong>
              </p>
              <p className="mt-2 text-[10px] font-medium text-red-600">
                Barang Rusak: -{report.summary.warehouse.totalDamagedOut} unit
              </p>
            </div>
          </div>

          {/* Rekapitulasi Per Cabang */}
          {report.branchBreakdown.length > 0 && (
            <div className={`${cardClass} p-4`}>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#f25f22]" />
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#141c27]">
                    Rekap Aktivitas Per Cabang ({report.period.label})
                  </h2>
                </div>
                <span className="text-[11px] text-[#555d68]">
                  Role akses: {user.role}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {report.branchBreakdown.map((b) => (
                  <div
                    key={b.branch}
                    className="rounded-xl bg-[#f8fafc] p-3 ring-1 ring-slate-200/70"
                  >
                    <p className="text-xs font-bold text-[#141c27]">
                      {getBranchLabel(b.branch)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#555d68]">
                      Tiket:{" "}
                      <strong className="font-mono text-[#141c27]">
                        {b.resolvedCount}/{b.ticketCount}
                      </strong>{" "}
                      selesai ({b.verifiedCount} verified)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#555d68]">
                      Mutasi Stok:{" "}
                      <strong className="font-mono text-[#141c27]">
                        {b.movementCount}
                      </strong>{" "}
                      (Servis -{b.serviceOutQty})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab Switcher + Detail Table */}
          <div className={`${cardClass} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e7ec] px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("orders")}
                  className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    activeTab === "orders"
                      ? "bg-[#f25f22] text-white"
                      : "bg-[#eff4ff] text-[#555d68] hover:text-[#141c27]"
                  }`}
                >
                  Pengajuan Servis ({report.serviceOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("tickets")}
                  className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    activeTab === "tickets"
                      ? "bg-[#f25f22] text-white"
                      : "bg-[#eff4ff] text-[#555d68] hover:text-[#141c27]"
                  }`}
                >
                  Tiket Servis &amp; NOC ({report.tickets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("movements")}
                  className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    activeTab === "movements"
                      ? "bg-[#f25f22] text-white"
                      : "bg-[#eff4ff] text-[#555d68] hover:text-[#141c27]"
                  }`}
                >
                  Mutasi Gudang ({report.movements.length})
                </button>
              </div>

              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari klien, tiket, SKU, PIC..."
                  className="h-9 w-60 rounded-xl bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {activeTab === "orders" && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="border-b border-[#e4e7ec] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-[#555d68]">
                    <tr>
                      <th className="px-5 py-3">Tanggal</th>
                      <th className="px-5 py-3">Klien / Perusahaan</th>
                      <th className="px-5 py-3">Lokasi &amp; Keluhan</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Estimasi Biaya</th>
                      <th className="px-5 py-3">Tiket &amp; PIC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4e7ec]/70">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-5 py-10 text-center text-xs text-[#555d68]"
                        >
                          Tidak ada pengajuan servis klien pada periode{" "}
                          {report.period.label}.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3 whitespace-nowrap font-mono text-[11px] text-[#555d68]">
                            {new Date(order.createdAt).toLocaleDateString(
                              "id-ID",
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <p className="font-semibold text-[#141c27]">
                              {order.clientName}
                            </p>
                            {order.companyName && (
                              <p className="text-[11px] text-[#555d68]">
                                {order.companyName}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 max-w-[260px]">
                            <p className="font-medium text-[#141c27]">
                              {order.location}
                            </p>
                            <p className="truncate text-[11px] text-[#555d68]">
                              {order.issueDescription}
                            </p>
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                ORDER_STATUS_STYLE[order.status] ??
                                "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {order.status}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right font-mono font-semibold text-[#141c27]">
                            {order.estimatedPrice
                              ? formatRupiah(order.estimatedPrice)
                              : "-"}
                          </td>
                          <td className="px-5 py-3">
                            {order.ticket ? (
                              <div>
                                <p className="font-medium text-[#141c27]">
                                  {order.ticket.title}
                                </p>
                                <p className="text-[11px] text-[#555d68]">
                                  PIC:{" "}
                                  {order.ticket.pic?.name ?? "Belum ditugaskan"}
                                </p>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                -
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === "tickets" && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="border-b border-[#e4e7ec] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-[#555d68]">
                    <tr>
                      <th className="px-5 py-3">Tanggal</th>
                      <th className="px-5 py-3">Judul Tiket</th>
                      <th className="px-5 py-3">Tipe &amp; Cabang</th>
                      <th className="px-5 py-3">PIC Teknisi</th>
                      <th className="px-5 py-3">Status Tiket</th>
                      <th className="px-5 py-3">Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4e7ec]/70">
                    {filteredTickets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-5 py-10 text-center text-xs text-[#555d68]"
                        >
                          Tidak ada tiket servis maupun NOC pada periode{" "}
                          {report.period.label}.
                        </td>
                      </tr>
                    ) : (
                      filteredTickets.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3 whitespace-nowrap font-mono text-[11px] text-[#555d68]">
                            {new Date(t.createdAt).toLocaleDateString("id-ID")}
                          </td>
                          <td className="px-5 py-3">
                            <p className="font-semibold text-[#141c27]">
                              {t.title}
                            </p>
                            <p className="text-[11px] text-[#555d68]">
                              {t.site?.name ??
                                t.serviceOrder?.companyName ??
                                t.serviceOrder?.clientName ??
                                "-"}
                            </p>
                          </td>
                          <td className="px-5 py-3">
                            <p className="font-mono text-[10.5px] font-bold text-[#141c27]">
                              {t.type}
                            </p>
                            <p className="text-[11px] text-[#555d68]">
                              {getBranchLabel(t.branch)}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-[#141c27]">
                            {t.pic?.name ?? "-"}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                TICKET_STATUS_STYLE[t.status] ??
                                "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                VERIFY_STATUS_STYLE[t.verificationStatus] ??
                                "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {t.verificationStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === "movements" && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-[#e4e7ec] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-[#555d68]">
                    <tr>
                      <th className="px-5 py-3">Tanggal</th>
                      <th className="px-5 py-3">SKU &amp; Barang</th>
                      <th className="px-5 py-3">Cabang</th>
                      <th className="px-5 py-3">Tipe Mutasi</th>
                      <th className="px-5 py-3 text-right">Qty</th>
                      <th className="px-5 py-3">Petugas &amp; Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4e7ec]/70">
                    {filteredMovements.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-5 py-10 text-center text-xs text-[#555d68]"
                        >
                          Belum ada mutasi stok gudang pada periode{" "}
                          {report.period.label}.
                        </td>
                      </tr>
                    ) : (
                      filteredMovements.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3 whitespace-nowrap font-mono text-[11px] text-[#555d68]">
                            {new Date(m.createdAt).toLocaleDateString("id-ID")}
                          </td>
                          <td className="px-5 py-3">
                            <p className="font-mono text-[11px] font-bold text-[#f25f22]">
                              {m.item.sku}
                            </p>
                            <p className="font-medium text-[#141c27]">
                              {m.item.name}
                            </p>
                          </td>
                          <td className="px-5 py-3 text-[#555d68]">
                            {getBranchLabel(m.item.branch)}
                          </td>
                          <td className="px-5 py-3 font-mono text-[10.5px] font-semibold text-[#141c27]">
                            {m.type}
                          </td>
                          <td className="px-5 py-3 text-right font-mono font-bold text-[#141c27]">
                            {m.quantity}
                          </td>
                          <td className="px-5 py-3 max-w-[260px]">
                            <p className="font-medium text-[#141c27]">
                              {m.user ? `${m.user.name} (${m.user.role})` : "System"}
                            </p>
                            <p className="truncate text-[11px] text-[#555d68]">
                              {m.notes ?? m.ticket?.title ?? "-"}
                            </p>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tampilan Formal A4 Print sesuai kelompok aktif */}
      {report && (
        <div className="hidden space-y-5 print:block print:text-black">
          <div className="flex items-start justify-between border-b-2 border-[#f25f22] pb-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#f25f22]">
                PT VISITIGA MEDIA — LAPORAN BULANAN
              </p>
              <h1 className="text-lg font-extrabold text-[#141c27]">
                Laporan {TAB_LABEL_MAP[activeTab]}
              </h1>
              <p className="text-[11px] text-slate-600">
                Periode: {report.period.label} · Cabang:{" "}
                {report.branchFilter === "ALL"
                  ? "Semua Cabang"
                  : getBranchLabel(report.branchFilter)}
              </p>
            </div>
            <div className="text-right text-[10px] text-slate-500">
              <p>Dicetak oleh: {user.name}</p>
              <p>{new Date(report.generatedAt).toLocaleString("id-ID")}</p>
            </div>
          </div>

          {activeTab === "orders" && (
            <>
              <div className="grid grid-cols-4 gap-3 text-xs">
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Total Pengajuan</p>
                  <p className="font-bold">{report.summary.serviceOrders.total} order</p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Pending / Proses</p>
                  <p className="font-bold">
                    {report.summary.serviceOrders.pending} pending ·{" "}
                    {report.summary.serviceOrders.approved} proses
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Selesai / Ditolak</p>
                  <p className="font-bold">
                    {report.summary.serviceOrders.completed} selesai ·{" "}
                    {report.summary.serviceOrders.rejected} ditolak
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Estimasi Nilai Servis</p>
                  <p className="font-bold">
                    {formatRupiah(
                      report.summary.serviceOrders.totalEstimatedRevenue,
                    )}
                  </p>
                </div>
              </div>

              <div>
                <h2 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-[#141c27]">
                  <FileBarChart2 className="h-3.5 w-3.5" />
                  <span>
                    Detail Pengajuan Servis Klien ({filteredOrders.length})
                  </span>
                </h2>
                <table className="w-full border-collapse border border-slate-300 text-[10px]">
                  <thead>
                    <tr className="bg-slate-100 text-left">
                      <th className="border border-slate-300 px-2 py-1.5">Tanggal</th>
                      <th className="border border-slate-300 px-2 py-1.5">Klien / Perusahaan</th>
                      <th className="border border-slate-300 px-2 py-1.5">Lokasi</th>
                      <th className="border border-slate-300 px-2 py-1.5">Status</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right">
                        Estimasi
                      </th>
                      <th className="border border-slate-300 px-2 py-1.5">Tiket &amp; PIC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="border border-slate-300 px-2 py-4 text-center text-slate-500"
                        >
                          Tidak ada pengajuan servis pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="border border-slate-300 px-2 py-1">
                            {new Date(o.createdAt).toLocaleDateString("id-ID")}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {o.companyName
                              ? `${o.clientName} (${o.companyName})`
                              : o.clientName}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {o.location}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {o.status}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-right">
                            {o.estimatedPrice ? formatRupiah(o.estimatedPrice) : "-"}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {o.ticket
                              ? `${o.ticket.pic?.name ?? "-"} · ${o.ticket.title}`
                              : "-"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === "tickets" && (
            <>
              <div className="grid grid-cols-4 gap-3 text-xs">
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Total Tiket</p>
                  <p className="font-bold">
                    {report.summary.tickets.total} tiket (NOC{" "}
                    {report.summary.tickets.nocInternal} · Klien{" "}
                    {report.summary.tickets.clientService})
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Status Pengerjaan</p>
                  <p className="font-bold">
                    {report.summary.tickets.resolved} selesai ·{" "}
                    {report.summary.tickets.inProgress} proses
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Verifikasi Admin</p>
                  <p className="font-bold">
                    {report.summary.tickets.verified} verified ·{" "}
                    {report.summary.tickets.needsRevision} revisi
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Site NOC</p>
                  <p className="font-bold">
                    {report.summary.noc.normalSites}/{report.summary.noc.totalSites}{" "}
                    normal
                  </p>
                </div>
              </div>

              <div>
                <h2 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-[#141c27]">
                  <FileBarChart2 className="h-3.5 w-3.5" />
                  <span>Detail Tiket Servis &amp; NOC ({filteredTickets.length})</span>
                </h2>
                <table className="w-full border-collapse border border-slate-300 text-[10px]">
                  <thead>
                    <tr className="bg-slate-100 text-left">
                      <th className="border border-slate-300 px-2 py-1.5">Tanggal</th>
                      <th className="border border-slate-300 px-2 py-1.5">Judul Tiket</th>
                      <th className="border border-slate-300 px-2 py-1.5">Tipe</th>
                      <th className="border border-slate-300 px-2 py-1.5">Cabang</th>
                      <th className="border border-slate-300 px-2 py-1.5">PIC</th>
                      <th className="border border-slate-300 px-2 py-1.5">Status</th>
                      <th className="border border-slate-300 px-2 py-1.5">Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTickets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="border border-slate-300 px-2 py-4 text-center text-slate-500"
                        >
                          Tidak ada tiket pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      filteredTickets.map((t) => (
                        <tr key={t.id}>
                          <td className="border border-slate-300 px-2 py-1">
                            {new Date(t.createdAt).toLocaleDateString("id-ID")}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {t.title}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {t.type}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {getBranchLabel(t.branch)}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {t.pic?.name ?? "-"}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {t.status}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {t.verificationStatus}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === "movements" && (
            <>
              <div className="grid grid-cols-4 gap-3 text-xs">
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Total Transaksi</p>
                  <p className="font-bold">
                    {report.summary.warehouse.movementCount} mutasi
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Barang Masuk (IN)</p>
                  <p className="font-bold">
                    +{report.summary.warehouse.totalIn} unit
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Keluar Servis</p>
                  <p className="font-bold">
                    -{report.summary.warehouse.totalServiceOut} unit
                  </p>
                </div>
                <div className="rounded border border-slate-300 p-2.5">
                  <p className="text-[10px] text-slate-500">Rusak &amp; Opname</p>
                  <p className="font-bold">
                    -{report.summary.warehouse.totalDamagedOut} unit (Net{" "}
                    {report.summary.warehouse.netOpname})
                  </p>
                </div>
              </div>

              <div>
                <h2 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-[#141c27]">
                  <FileBarChart2 className="h-3.5 w-3.5" />
                  <span>
                    Detail Mutasi Stok Gudang ({filteredMovements.length})
                  </span>
                </h2>
                <table className="w-full border-collapse border border-slate-300 text-[10px]">
                  <thead>
                    <tr className="bg-slate-100 text-left">
                      <th className="border border-slate-300 px-2 py-1.5">Tanggal</th>
                      <th className="border border-slate-300 px-2 py-1.5">Cabang</th>
                      <th className="border border-slate-300 px-2 py-1.5">SKU</th>
                      <th className="border border-slate-300 px-2 py-1.5">Nama Barang</th>
                      <th className="border border-slate-300 px-2 py-1.5">Tipe</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-right">
                        Qty
                      </th>
                      <th className="border border-slate-300 px-2 py-1.5">
                        Petugas &amp; Catatan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMovements.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="border border-slate-300 px-2 py-4 text-center text-slate-500"
                        >
                          Tidak ada mutasi stok gudang pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      filteredMovements.map((m) => (
                        <tr key={m.id}>
                          <td className="border border-slate-300 px-2 py-1">
                            {new Date(m.createdAt).toLocaleDateString("id-ID")}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {getBranchLabel(m.item.branch)}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 font-mono">
                            {m.item.sku}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {m.item.name}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {m.type}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-right font-bold">
                            {m.quantity}
                          </td>
                          <td className="border border-slate-300 px-2 py-1">
                            {m.user ? m.user.name : "System"} ·{" "}
                            {m.notes ?? m.ticket?.title ?? "-"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
