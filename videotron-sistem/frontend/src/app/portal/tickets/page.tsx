"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Layers,
  Monitor,
  Plus,
  Search,
  Wrench,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { BRANCH_LABELS } from "@/lib/auth";
import {
  fetchTickets,
  type TicketDto,
  type TicketStatus,
  type TicketType,
} from "@/lib/portal-api";

function TicketsManagementContent() {
  const searchParams = useSearchParams();
  const queryType = searchParams.get("type") as TicketType | null;
  const { user, lastEvent } = usePortalContext();
  const isAdminReviewer =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [tickets, setTickets] = useState<TicketDto[]>([]);

  const [typeFilter, setTypeFilter] = useState<TicketType | "ALL">(
    queryType === "NOC_INTERNAL" || queryType === "CLIENT_SERVICE"
      ? queryType
      : "ALL",
  );
  const [statusFilter, setStatusFilter] = useState<TicketStatus | "ALL">("ALL");
  const [ticketSearch, setTicketSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    if (queryType === "NOC_INTERNAL" || queryType === "CLIENT_SERVICE") {
      setTypeFilter(queryType);
    } else {
      setTypeFilter("ALL");
    }
  }, [queryType]);

  useEffect(() => {
    setPage(1);
  }, [typeFilter, statusFilter, ticketSearch]);

  const loadData = useCallback(async () => {
    try {
      const tList = await fetchTickets();
      setTickets(tList);
    } catch {
      // ignore background fetch error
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

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (t.site?.name ?? "").toLowerCase().includes(q) ||
        (t.serviceOrder?.location ?? "").toLowerCase().includes(q) ||
        (t.pic?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [tickets, typeFilter, statusFilter, ticketSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / pageSize));
  const pagedTickets = filteredTickets.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Manajemen Tiket NOC & Servis Klien
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            {isAdminReviewer
              ? "Tinjau bukti foto, pemakaian suku cadang, dan verifikasi kesesuaian kegiatan PIC."
              : "Wajib lampirkan foto bukti masalah saat mulai/buat tiket dan foto pemulihan saat menutup tiket."}
          </p>
        </div>

        {user.role === "PIC" && (
          <div className="flex items-center gap-2">
            <Link
              href="/portal/tickets/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#f25f22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#dc4f14]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Tiket NOC</span>
            </Link>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-900/[0.06]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={ticketSearch}
            onChange={(e) => setTicketSearch(e.target.value)}
            placeholder="Cari ID tiket, judul, site, atau PIC..."
            className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown
            size="md"
            icon={Layers}
            ariaLabel="Filter tipe tiket"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: "ALL", label: "Semua Tipe", icon: Layers },
              { value: "NOC_INTERNAL", label: "NOC Internal", icon: Monitor },
              { value: "CLIENT_SERVICE", label: "Servis Klien", icon: Wrench },
            ]}
          />

          <FilterDropdown
            size="md"
            icon={Activity}
            ariaLabel="Filter status tiket"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "ALL", label: "Semua Status", icon: Activity },
              { value: "OPEN", label: "OPEN", icon: Activity },
              { value: "IN_PROGRESS", label: "IN_PROGRESS", icon: Wrench },
              { value: "RESOLVED", label: "RESOLVED", icon: CheckCircle2 },
            ]}
          />
        </div>
      </div>

      {/* Tickets Table */}
      <div className="flex flex-col overflow-visible rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-center text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
              <tr>
                <th className="px-5 py-3 text-center">Tiket</th>
                <th className="px-5 py-3 text-center">Tipe</th>
                <th className="px-5 py-3 text-center">Lokasi / Site</th>
                <th className="px-5 py-3 text-center">PIC</th>
                <th className="px-5 py-3 text-center">Status</th>
                <th className="px-5 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedTickets.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-slate-400"
                  >
                    Tidak ada tiket pada filter ini.
                  </td>
                </tr>
              ) : (
                pagedTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[#fafbfd]">
                    <td className="px-5 py-3">
                      <Link
                        href={`/portal/tickets/${t.id}`}
                        className="font-mono text-[11px] font-bold text-[#f25f22] hover:underline"
                      >
                        TKT-{t.id.slice(0, 6).toUpperCase()}
                      </Link>
                      <Link
                        href={`/portal/tickets/${t.id}`}
                        className="block font-semibold text-[#141c27] hover:text-[#f25f22]"
                      >
                        {t.title}
                      </Link>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] font-semibold text-slate-600">
                      {t.type}
                    </td>
                    <td className="px-5 py-3 text-slate-700">
                      {t.site?.name ??
                        t.serviceOrder?.location ??
                        "Lokasi Lapangan"}
                    </td>
                    <td className="px-5 py-3">
                      {t.pic ? (
                        <div>
                          <span className="font-medium text-[#141c27]">
                            {t.pic.name}
                          </span>
                          <p className="text-[10.5px] text-[#555d68]">
                            {BRANCH_LABELS[t.pic.branch ?? "BANDUNG"]}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">
                          Belum ditugaskan
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${t.status === "OPEN"
                            ? "bg-red-100 text-red-700"
                            : t.status === "IN_PROGRESS"
                              ? "bg-[#fff4ef] text-[#f25f22]"
                              : "bg-emerald-100 text-emerald-800"
                            }`}
                        >
                          {t.status}
                        </span>
                        {t.status !== "OPEN" && (
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold ${t.verificationStatus === "VERIFIED"
                              ? "bg-emerald-50 text-emerald-700"
                              : t.verificationStatus === "NEEDS_REVISION"
                                ? "bg-red-50 text-red-700"
                                : "bg-amber-50 text-amber-700"
                              }`}
                          >
                            {t.verificationStatus === "VERIFIED"
                              ? "Verifikasi: Sesuai"
                              : t.verificationStatus === "NEEDS_REVISION"
                                ? "Verifikasi: Belum Sesuai"
                                : "Menunggu Verifikasi"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/portal/tickets/${t.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#f25f22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#dc4f14]"
                      >
                        <span>Inspect & Fix</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-[#e4e7ec] bg-[#fafbfd] px-5 py-3 text-xs text-[#555d68]">
          <span>
            Menampilkan {pagedTickets.length} dari {filteredTickets.length}{" "}
            tiket
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] disabled:opacity-45"
            >
              Sebelumnya
            </button>
            <span className="font-mono text-[11px] font-bold">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] disabled:opacity-45"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TicketsPage() {
  return (
    <PortalShell title="Tickets & Mandatory Photo" allowedRoles={["SUPER_ADMIN", "ADMIN", "PIC"]}>
      <Suspense
        fallback={
          <div className="py-12 text-center text-xs text-slate-400">
            Memuat daftar tiket...
          </div>
        }
      >
        <TicketsManagementContent />
      </Suspense>
    </PortalShell>
  );
}
