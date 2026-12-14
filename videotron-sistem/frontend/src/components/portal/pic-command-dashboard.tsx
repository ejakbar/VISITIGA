"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Layers,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Ticket,
  Trash2,
  Video,
  Wrench,
} from "lucide-react";
import { CctvHlsPlayer } from "@/components/portal/cctv-hls-player";
import { CctvPathModal } from "@/components/portal/cctv-path-modal";
import { DeleteSiteModal } from "@/components/portal/delete-site-modal";
import {
  PcStatusBadge,
  RustdeskPasswordCopyButton,
  useNowTick,
} from "@/components/portal/pc-status-badge";
import { RustdeskAgentModal } from "@/components/portal/rustdesk-agent-modal";
import {
  DonutChartCard,
  HorizontalBarChartCard,
  type ChartSegment,
} from "@/components/portal/dashboard-charts";
import { usePortalContext } from "@/components/portal/portal-shell";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  fetchNocSites,
  fetchNocSummary,
  fetchTickets,
  type NocSummaryDto,
  type SiteStatus,
  type TicketDto,
  type TicketType,
  type VideotronSiteDto,
} from "@/lib/portal-api";

const NocIndonesiaMap = dynamic(
  () => import("@/components/portal/noc-indonesia-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-xl bg-slate-100 text-xs font-medium text-slate-500">
        Memuat Peta Indonesia NOC...
      </div>
    ),
  },
);

const cardClass =
  "rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

export function PicCommandDashboard() {
  const { user, lastEvent } = usePortalContext();

  const [sites, setSites] = useState<VideotronSiteDto[]>([]);
  const [summary, setSummary] = useState<NocSummaryDto | null>(null);
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [selectedSite, setSelectedSite] = useState<VideotronSiteDto | null>(null);
  const [cctvModalSite, setCctvModalSite] = useState<VideotronSiteDto | null>(null);
  const [deleteModalSite, setDeleteModalSite] = useState<VideotronSiteDto | null>(null);
  const [rustdeskModalSite, setRustdeskModalSite] = useState<VideotronSiteDto | null>(null);
  const nowMs = useNowTick(15_000);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [mapFilter, setMapFilter] = useState<SiteStatus | "ALL">("ALL");
  const [ticketTypeFilter, setTicketTypeFilter] = useState<TicketType | "ALL">(
    "ALL",
  );
  const [ticketSearch, setTicketSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [siteList, sum, ticketList] = await Promise.all([
        fetchNocSites().catch(() => []),
        fetchNocSummary().catch(() => null),
        fetchTickets().catch(() => []),
      ]);
      setSites(siteList);
      setSummary(sum);
      setTickets(ticketList);
      setSelectedSite((prev) => {
        if (!prev) return siteList[0] ?? null;
        return siteList.find((s) => s.id === prev.id) ?? siteList[0] ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const poll = window.setInterval(() => {
      void loadData();
    }, 30_000);
    return () => window.clearInterval(poll);
  }, [loadData]);

  useEffect(() => {
    if (lastEvent) {
      void loadData();
    }
  }, [lastEvent, loadData]);

  useEffect(() => {
    setPage(1);
  }, [ticketTypeFilter, ticketSearch]);

  const filteredMapSites = useMemo(() => {
    if (mapFilter === "ALL") return sites;
    return sites.filter((s) => s.status === mapFilter);
  }, [sites, mapFilter]);

  const activeTickets = useMemo(
    () => tickets.filter((t) => t.status !== "RESOLVED"),
    [tickets],
  );

  const clientServiceActive = useMemo(
    () => activeTickets.filter((t) => t.type === "CLIENT_SERVICE"),
    [activeTickets],
  );

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketTypeFilter !== "ALL" && t.type !== ticketTypeFilter)
        return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.site?.name ?? "").toLowerCase().includes(q) ||
        (t.serviceOrder?.location ?? "").toLowerCase().includes(q) ||
        (t.pic?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [tickets, ticketTypeFilter, ticketSearch]);

  const slaPercent = useMemo(() => {
    if (!summary || summary.totalSites === 0) return 100;
    return Math.round((summary.normalSites / summary.totalSites) * 1000) / 10;
  }, [summary]);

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

  const siteHealthSegments = useMemo<ChartSegment[]>(() => {
    const normal = sites.filter((s) => s.status === "NORMAL").length;
    const attention = sites.filter((s) => s.status === "NEEDS_ATTENTION").length;
    return [
      { label: "NORMAL", value: normal, color: "#10b981" },
      { label: "NEEDS_ATTENTION", value: attention, color: "#ef4444" },
    ];
  }, [sites]);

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

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / pageSize));
  const pagedTickets = filteredTickets.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Dashboard PIC NOC — {user.name}
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Pemantauan titik videotron, pratinjau CCTV, remote RustDesk, dan
            penanganan tiket kerja.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/portal/noc/sites/new"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
          >
            <Plus className="h-3.5 w-3.5 text-[#f25f22]" />
            <span>Tambah Titik CCTV</span>
          </Link>
          <VisitigaButton asChild size="sm">
            <Link href="/portal/tickets/new">
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Tiket NOC</span>
            </Link>
          </VisitigaButton>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 3 KPI Strip Cards (Frame 8:2640) */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className={`${cardClass} p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#555d68]">
              Total Active Sites
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {summary?.normalSites ?? 0}
            </span>
            <span className="text-xs font-semibold text-[#555d68]">
              / {summary?.totalSites ?? sites.length} Normal
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${slaPercent}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#555d68]">
            <span>{slaPercent}% Operational</span>
            <span className="font-mono font-bold text-red-600">
              {summary?.attentionSites ?? 0} Perlu Perhatian
            </span>
          </div>
        </div>

        <div className={`${cardClass} p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#555d68]">
              Open & In-Progress Tickets
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
              <Ticket className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {activeTickets.length}
            </span>
            <span className="rounded bg-[#fff4ef] px-2 py-0.5 font-mono text-[10px] font-bold text-[#f25f22]">
              ACTIVE DISPATCH
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between text-[11px] text-[#555d68]">
            <span>
              OPEN: <strong>{tickets.filter((t) => t.status === "OPEN").length}</strong> · IN_PROGRESS:{" "}
              <strong>{tickets.filter((t) => t.status === "IN_PROGRESS").length}</strong>
            </span>
            <Link
              href="/portal/tickets"
              className="font-semibold text-[#f25f22] hover:underline"
            >
              Semua →
            </Link>
          </div>
        </div>

        <div className={`${cardClass} p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#555d68]">
              Tiket Servis Klien Aktif
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eff4ff] text-[#141c27]">
              <Wrench className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-[#141c27]">
              {clientServiceActive.length}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-[#141c27]">
              CLIENT SERVICE
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between text-[11px] text-[#555d68]">
            <span>Wajib foto masalah, sparepart & pemulihan</span>
            <Link
              href="/portal/tickets?type=CLIENT_SERVICE"
              className="font-semibold text-[#f25f22] hover:underline"
            >
              Kelola →
            </Link>
          </div>
        </div>
      </div>

      {/* Data Diagrams Section (PIC) */}
      <div className="grid gap-5 lg:grid-cols-3">
        <DonutChartCard
          title="Distribusi Status Tiket"
          subtitle="Progres penanganan tiket kerja"
          centerLabel="Tiket"
          segments={ticketStatusSegments}
          emptyText="Belum ada tiket kerja."
        />
        <DonutChartCard
          title="Kesehatan Titik NOC"
          subtitle="Status operasional site videotron"
          centerLabel="Site"
          segments={siteHealthSegments}
          emptyText="Belum ada titik NOC terdaftar."
        />
        <HorizontalBarChartCard
          title="Komposisi Tipe Tiket"
          subtitle="Perbandingan gangguan NOC & servis klien"
          items={ticketTypeSegments}
          unit="tiket"
          emptyText="Belum ada tiket kerja."
        />
      </div>

      {/* Center 2-Column Split: GIS Map (Left) + Surveillance Feeds Grid 2x2 (Right) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: GIS Map */}
        <div className={`${cardClass} flex flex-col p-4 lg:col-span-7`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#141c27]">
                Peta GIS Jaringan Videotron
              </h2>
              <p className="text-[11px] text-[#555d68]">
                Pilih pin site untuk inspeksi cepat, RustDesk, atau buka detail.
              </p>
            </div>
            <FilterDropdown
              icon={Activity}
              ariaLabel="Filter status peta NOC"
              value={mapFilter}
              onChange={setMapFilter}
              options={[
                { value: "ALL", label: "Semua Status", icon: Activity },
                { value: "NORMAL", label: "NORMAL", icon: CheckCircle2 },
                { value: "NEEDS_ATTENTION", label: "NEEDS_ATTENTION", icon: AlertTriangle },
              ]}
            />
          </div>

          <div className="min-h-[380px] flex-1 overflow-hidden rounded-xl border border-[#e4e7ec]">
            <NocIndonesiaMap
              sites={filteredMapSites}
              selectedSite={selectedSite}
              onSelectSite={setSelectedSite}
            />
          </div>

          {selectedSite && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f8f9ff] px-3.5 py-2.5 text-xs ring-1 ring-slate-900/[0.04]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${selectedSite.status === "NORMAL"
                      ? "bg-emerald-500"
                      : "bg-red-500"
                      }`}
                  />
                  <span className="font-bold text-[#141c27]">
                    {selectedSite.name}
                  </span>
                  <span className="font-mono text-[10.5px] text-[#555d68]">
                    ({selectedSite.location})
                  </span>
                  <PcStatusBadge site={selectedSite} nowMs={nowMs} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCctvModalSite(selectedSite)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                >
                  <Settings2 className="h-3 w-3 text-[#f25f22]" />
                  <span>{selectedSite.cctvUrl ? "Edit Path CCTV" : "Add Path CCTV"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRustdeskModalSite(selectedSite)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                >
                  <Monitor className="h-3 w-3 text-[#f25f22]" />
                  <span>{selectedSite.rustdeskId ? "RustDesk & PC" : "Atur RustDesk"}</span>
                </button>
                {selectedSite.rustdeskPassword && (
                  <RustdeskPasswordCopyButton
                    password={selectedSite.rustdeskPassword}
                  />
                )}
                {selectedSite.rustdeskUri && (
                  <a
                    href={selectedSite.rustdeskUri}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#f25f22] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#dc4f14]"
                  >
                    <Monitor className="h-3 w-3" />
                    <span>RustDesk</span>
                  </a>
                )}
                <Link
                  href={`/portal/noc/${selectedSite.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                >
                  <span>Detail Site</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
                <button
                  type="button"
                  onClick={() => setDeleteModalSite(selectedSite)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Hapus Titik</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Surveillance Feeds */}
        {(() => {
          const previewSites = sites.slice(0, 4);
          return (
            <div className={`${cardClass} flex flex-col p-4 lg:col-span-5 lg:self-start`}>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Video className="h-4 w-4 text-[#f25f22]" />
                  <h2 className="text-sm font-bold text-[#141c27]">
                    {previewSites.length === 0
                      ? "Pratinjau CCTV"
                      : previewSites.length === 4
                        ? "Pratinjau CCTV (Grid 2×2)"
                        : `Pratinjau CCTV (${previewSites.length} Titik)`}
                  </h2>
                </div>
                <Link
                  href="/portal/noc"
                  className="text-[11px] font-semibold text-[#f25f22] hover:underline"
                >
                  Wall Penuh →
                </Link>
              </div>

              {previewSites.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-400">
                  Belum ada titik CCTV terdaftar.
                </div>
              ) : (
                <div
                  className={`grid content-start gap-3 ${previewSites.length === 1 ? "grid-cols-1" : "sm:grid-cols-2"}`}
                >
                  {previewSites.map((site) => (
                    <div
                      key={site.id}
                      className="flex flex-col rounded-xl border border-[#e4e7ec] bg-[#fafbfd] p-2.5"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-1 px-1">
                        <Link
                          href={`/portal/noc/${site.id}`}
                          className="truncate text-[11px] font-bold text-[#141c27] hover:text-[#f25f22]"
                        >
                          {site.name}
                        </Link>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setCctvModalSite(site)}
                            title={site.cctvUrl ? "Edit Path CCTV" : "Add Path CCTV"}
                            className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#555d68] hover:bg-orange-50 hover:text-[#f25f22]"
                          >
                            {site.cctvUrl ? "Edit Path" : "+ Path"}
                          </button>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${site.status === "NORMAL"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                              }`}
                          >
                            {site.status === "NORMAL" ? "OK" : "ALERT"}
                          </span>
                          <PcStatusBadge site={site} nowMs={nowMs} compact />
                        </div>
                      </div>
                      <CctvHlsPlayer
                        hlsUrl={site.hlsUrl ?? site.streamUrls?.hlsUrl ?? null}
                        webrtcUrl={site.webrtcUrl ?? site.streamUrls?.webrtcUrl ?? null}
                        siteName={site.name}
                        onConfigure={() => setCctvModalSite(site)}
                        configureLabel="Add Path CCTV"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Bottom: Active Work Tickets & Maintenance Orders */}
      <div className={`${cardClass} flex flex-col overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e7ec] px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-[#141c27]">
              Antrean Tiket Kerja & Pemeliharaan
            </h2>
            <p className="text-[11px] text-[#555d68]">
              Klik Inspect & Fix untuk membuka workbench 12-kolom (Foto Wajib &
              Potong Stok Sparepart).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={ticketSearch}
                onChange={(e) => setTicketSearch(e.target.value)}
                placeholder="Cari tiket atau site..."
                className="h-8 w-full rounded-lg bg-[#eff4ff] pr-2.5 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            <FilterDropdown
              icon={Layers}
              ariaLabel="Filter tipe tiket kerja"
              value={ticketTypeFilter}
              onChange={setTicketTypeFilter}
              options={[
                { value: "ALL", label: "Semua Tipe", icon: Layers },
                { value: "NOC_INTERNAL", label: "NOC Internal", icon: Monitor },
                { value: "CLIENT_SERVICE", label: "Servis Klien", icon: Wrench },
              ]}
            />
          </div>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-center text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
              <tr>
                <th className="px-5 py-3 text-center">Ticket ID</th>
                <th className="px-5 py-3 text-center">Tipe</th>
                <th className="px-5 py-3 text-center">Lokasi / Klien</th>
                <th className="px-5 py-3 text-center">Status</th>
                <th className="px-5 py-3 text-center">PIC</th>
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
                    Tidak ada tiket kerja yang sesuai filter.
                  </td>
                </tr>
              ) : (
                pagedTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[#fafbfd]">
                    <td className="px-5 py-3">
                      <p className="font-mono text-[11px] font-bold text-[#f25f22]">
                        TKT-{t.id.slice(0, 6).toUpperCase()}
                      </p>
                      <p className="font-semibold text-[#141c27]">{t.title}</p>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-[#555d68]">
                      {t.type}
                    </td>
                    <td className="px-5 py-3 text-[#141c27]">
                      {t.site?.name ?? t.serviceOrder?.location ?? "Lapangan"}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${t.status === "OPEN"
                          ? "bg-red-100 text-red-700"
                          : t.status === "IN_PROGRESS"
                            ? "bg-[#fff4ef] text-[#f25f22]"
                            : "bg-emerald-100 text-emerald-700"
                          }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-[#555d68]">
                      {t.pic?.name ?? "Belum ditugaskan"}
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
            Menampilkan {pagedTickets.length} dari {filteredTickets.length} tiket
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

      {cctvModalSite && (
        <CctvPathModal
          site={cctvModalSite}
          onClose={() => setCctvModalSite(null)}
          onSaved={async (updated) => {
            setFeedback(`Path CCTV untuk "${updated.name}" berhasil disimpan.`);
            await loadData();
          }}
        />
      )}

      {deleteModalSite && (
        <DeleteSiteModal
          site={deleteModalSite}
          onClose={() => setDeleteModalSite(null)}
          onDeleted={async (deleted) => {
            setFeedback(`Titik "${deleted.name}" berhasil dihapus.`);
            setSelectedSite((prev) => (prev?.id === deleted.id ? null : prev));
            await loadData();
          }}
        />
      )}

      {rustdeskModalSite && (
        <RustdeskAgentModal
          site={rustdeskModalSite}
          onClose={() => setRustdeskModalSite(null)}
          onUpdated={async (_updated, msg) => {
            if (msg) setFeedback(msg);
            await loadData();
          }}
        />
      )}
    </div>
  );
}
