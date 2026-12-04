"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { type ServiceOrderStatus } from "@/lib/api";
import { sanitizeDynamicText } from "@/lib/sanitize";
import {
  fetchServiceOrders,
  type ServiceOrderDto,
} from "@/lib/portal-api";

const PAGE_SIZE = 10;

function ServiceRequestsContent() {
  const { lastEvent } = usePortalContext();

  const [orders, setOrders] = useState<ServiceOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ServiceOrderStatus | "ALL">(
    "ALL",
  );
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const orderList = await fetchServiceOrders();
      setOrders(orderList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent) {
      void loadData();
    }
  }, [lastEvent, loadData]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const counts = useMemo(() => {
    return {
      ALL: orders.length,
      PENDING: orders.filter((o) => o.status === "PENDING").length,
      APPROVED: orders.filter((o) => o.status === "APPROVED").length,
      REJECTED: orders.filter((o) => o.status === "REJECTED").length,
      COMPLETED: orders.filter((o) => o.status === "COMPLETED").length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        (o.companyName ?? "").toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q) ||
        o.issueDescription.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx =
    filteredOrders.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(filteredOrders.length, safePage * PAGE_SIZE);
  const pagedOrders = filteredOrders.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Pengajuan Servis Klien
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Review pengajuan servis klien publik, input estimasi harga, dan
            konversi otomatis menjadi tiket teknisi.
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ID order, nama klien, perusahaan, atau lokasi..."
            className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] placeholder:text-[#555d68]/65 focus:border-[#f25f22] focus:bg-white focus:outline-none"
          />
        </div>

        <FilterDropdown
          size="md"
          icon={Activity}
          ariaLabel="Filter status pengajuan servis"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "ALL", label: `Semua (${counts.ALL})`, icon: Activity },
            {
              value: "PENDING",
              label: `PENDING (${counts.PENDING})`,
              icon: Clock,
            },
            {
              value: "APPROVED",
              label: `APPROVED (${counts.APPROVED})`,
              icon: CheckCircle2,
            },
            {
              value: "REJECTED",
              label: `REJECTED (${counts.REJECTED})`,
              icon: XCircle,
            },
            {
              value: "COMPLETED",
              label: `COMPLETED (${counts.COMPLETED})`,
              icon: CheckCircle2,
            },
          ]}
        />
      </div>

      {/* Table */}
      <div className="flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
              <tr>
                <th className="px-5 py-3">Order ID</th>
                <th className="px-5 py-3">Klien / Perusahaan</th>
                <th className="px-5 py-3">Lokasi & Keluhan</th>
                <th className="px-5 py-3">Estimasi</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-slate-400"
                  >
                    Tidak ada pengajuan servis yang sesuai filter.
                  </td>
                </tr>
              ) : (
                pagedOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#fafbfd]">
                    <td className="px-5 py-3 font-mono font-bold text-[#f25f22]">
                      <Link
                        href={`/portal/service-requests/${o.id}`}
                        className="hover:underline"
                      >
                        SR-{o.id.slice(0, 6).toUpperCase()}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#141c27]">
                        {o.clientName}
                      </p>
                      <p className="text-[11px] text-[#555d68]">
                        {o.companyName ?? o.clientPhone}
                      </p>
                    </td>
                    <td className="max-w-xs px-5 py-3">
                      <p className="font-medium text-[#141c27]">{o.location}</p>
                      <p className="truncate text-[11px] text-[#555d68]">
                        {sanitizeDynamicText(o.issueDescription)}
                      </p>
                    </td>
                    <td className="px-5 py-3 font-mono font-semibold text-[#141c27]">
                      {o.estimatedPrice
                        ? `Rp ${Number(o.estimatedPrice).toLocaleString("id-ID")}`
                        : "—"}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${
                          o.status === "PENDING"
                            ? "bg-amber-100 text-amber-800"
                            : o.status === "APPROVED"
                              ? "bg-blue-100 text-blue-800"
                              : o.status === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-700"
                        }`}
                      >
                        {o.status === "PENDING" && <Clock className="h-3 w-3" />}
                        {o.status === "APPROVED" && (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {o.status === "COMPLETED" && (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {o.status === "REJECTED" && (
                          <XCircle className="h-3 w-3" />
                        )}
                        {o.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/portal/service-requests/${o.id}`}
                        className="inline-flex items-center rounded-lg bg-[#f25f22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#dc4f14]"
                      >
                        Review
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-[#e4e7ec] bg-[#fafbfd] px-5 py-3 text-xs text-[#555d68]">
          <span>
            Menampilkan <strong className="text-[#141c27]">{startIdx}</strong>–
            <strong className="text-[#141c27]">{endIdx}</strong> dari{" "}
            <strong className="text-[#141c27]">{filteredOrders.length}</strong>{" "}
            pengajuan
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Sebelumnya
            </button>
            <span className="px-1.5 font-mono text-[11px] font-bold text-[#141c27]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ServiceRequestsPage() {
  return (
    <PortalShell
      title="Service Requests"
      allowedRoles={["SUPER_ADMIN", "ADMIN"]}
    >
      <ServiceRequestsContent />
    </PortalShell>
  );
}
