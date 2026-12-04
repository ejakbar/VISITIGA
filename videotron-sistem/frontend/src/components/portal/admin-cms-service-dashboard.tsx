"use client";

import Link from "next/link";
import { sanitizeDynamicText } from "@/lib/sanitize";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe,
  RefreshCw,
  Ticket,
} from "lucide-react";
import {
  DonutChartCard,
  type ChartSegment,
} from "@/components/portal/dashboard-charts";
import { usePortalContext } from "@/components/portal/portal-shell";
import {
  fetchServiceOrders,
  fetchTickets,
  type ServiceOrderDto,
  type TicketDto,
} from "@/lib/portal-api";

export function AdminCmsServiceDashboard() {
  const { user, lastEvent } = usePortalContext();

  const [orders, setOrders] = useState<ServiceOrderDto[]>([]);
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchServiceOrders().then(setOrders).catch(() => setOrders([])),
        fetchTickets().then(setTickets).catch(() => setTickets([])),
      ]);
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

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === "PENDING"),
    [orders],
  );
  const serviceTickets = useMemo(
    () => tickets.filter((t) => t.type === "CLIENT_SERVICE"),
    [tickets],
  );
  const activeServiceTickets = useMemo(
    () => serviceTickets.filter((t) => t.status !== "RESOLVED"),
    [serviceTickets],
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
    const open = serviceTickets.filter((t) => t.status === "OPEN").length;
    const inProgress = serviceTickets.filter(
      (t) => t.status === "IN_PROGRESS",
    ).length;
    const resolved = serviceTickets.filter(
      (t) => t.status === "RESOLVED",
    ).length;
    return [
      { label: "OPEN", value: open, color: "#ef4444" },
      { label: "IN_PROGRESS", value: inProgress, color: "#f25f22" },
      { label: "RESOLVED", value: resolved, color: "#10b981" },
    ];
  }, [serviceTickets]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Dashboard Admin CMS & Servis — {user.name}
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Pengelolaan konten Company Profile CMS, pengajuan servis klien, dan
            tiket layanan servis.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/portal/cms"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#f25f22] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#dc4f14]"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Kelola CMS Publik</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/portal/cms"
          className="group rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Company Profile CMS
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eff4ff] text-[#141c27]">
              <Globe className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">CMS</span>
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
              PUBLIK
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>Edit konten & portofolio</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/service-requests"
          className="group rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Pending Service Requests
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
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
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>Menunggu review & estimasi</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/portal/tickets?type=CLIENT_SERVICE"
          className="group rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Tiket Servis Aktif
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff4ef] text-[#f25f22]">
              <Ticket className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {activeServiceTickets.length}
            </span>
            <span className="rounded bg-[#fff4ef] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f25f22]">
              OPEN / IN_PROGRESS
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-slate-500">
            <span>Penanganan teknisi lapangan</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>

        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Tiket Servis Selesai
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {serviceTickets.filter((t) => t.status === "RESOLVED").length}
            </span>
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
              RESOLVED
            </span>
          </div>
          <p className="mt-3 text-[11.5px] text-slate-500">
            Dari total {serviceTickets.length} tiket servis klien
          </p>
        </div>
      </div>

      {/* Data Diagrams */}
      <div className="grid gap-5 lg:grid-cols-2">
        <DonutChartCard
          title="Status Pengajuan Servis"
          subtitle="Proporsi approval & penyelesaian order servis"
          centerLabel="Order"
          segments={serviceOrderSegments}
          emptyText="Belum ada pengajuan servis tercatat."
        />
        <DonutChartCard
          title="Distribusi Status Tiket Servis"
          subtitle="Perbandingan tiket OPEN, IN_PROGRESS, dan RESOLVED"
          centerLabel="Tiket"
          segments={ticketStatusSegments}
          emptyText="Belum ada tiket servis tercatat."
        />
      </div>

      {/* Pending Service Requests Queue */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[#141c27]">
              Antrean Pengajuan Servis Terbaru
            </h2>
            <span className="rounded-full bg-[#fff4ef] px-2 py-0.5 font-mono text-[11px] font-bold text-[#f25f22]">
              {pendingOrders.length} pending
            </span>
          </div>
          <Link
            href="/portal/service-requests"
            className="text-xs font-semibold text-[#f25f22] hover:underline"
          >
            Semua Pengajuan →
          </Link>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
            Tidak ada pengajuan servis yang menunggu review saat ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingOrders.slice(0, 6).map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#141c27]">
                    <span className="font-mono font-bold text-[#f25f22]">
                      REQ-{o.id.slice(0, 6).toUpperCase()}
                    </span>{" "}
                    — {sanitizeDynamicText(o.issueDescription)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Lokasi: {o.location} · Oleh{" "}
                    {o.companyName ?? o.clientName}
                  </p>
                </div>
                <Link
                  href="/portal/service-requests"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                >
                  Review
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
