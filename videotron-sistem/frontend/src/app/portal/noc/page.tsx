"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  LayoutGrid,
  List,
  Map as MapIcon,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { CctvHlsPlayer } from "@/components/portal/cctv-hls-player";
import { CctvPathModal } from "@/components/portal/cctv-path-modal";
import { DeleteSiteModal } from "@/components/portal/delete-site-modal";
import {
  formatHeartbeatAge,
  PcStatusBadge,
  RustdeskPasswordCopyButton,
  useNowTick,
} from "@/components/portal/pc-status-badge";
import { RustdeskAgentModal } from "@/components/portal/rustdesk-agent-modal";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { SiteManifestPanel } from "@/components/portal/site-manifest-panel";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import {
  fetchNocSiteManifest,
  fetchNocSites,
  triggerSiteHeartbeat,
  verifyNocSite,
  type SiteProjectManifestDto,
  type SiteStatus,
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

function NocMonitoringContent() {
  const { user, lastEvent } = usePortalContext();
  const isPic = user.role === "PIC";
  const canManageCctv =
    user.role === "PIC" || user.role === "SUPER_ADMIN";
  const isAdminReviewer =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [sites, setSites] = useState<VideotronSiteDto[]>([]);
  const [selectedSite, setSelectedSite] = useState<VideotronSiteDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"map" | "wall" | "list">("map");
  const [statusFilter, setStatusFilter] = useState<SiteStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [cctvModalSite, setCctvModalSite] = useState<VideotronSiteDto | null>(null);
  const [deleteModalSite, setDeleteModalSite] = useState<VideotronSiteDto | null>(null);
  const [rustdeskModalSite, setRustdeskModalSite] = useState<VideotronSiteDto | null>(null);
  const nowMs = useNowTick(15_000);
  const [selectedManifest, setSelectedManifest] =
    useState<SiteProjectManifestDto | null>(null);
  const [verifyNotesInput, setVerifyNotesInput] = useState("");
  const [verifying, setVerifying] = useState(false);

  const selectedSiteId = selectedSite?.id;
  useEffect(() => {
    if (!selectedSiteId) return;
    let active = true;
    void fetchNocSiteManifest(selectedSiteId)
      .then((m) => {
        if (active) setSelectedManifest(m);
      })
      .catch(() => {
        if (active) setSelectedManifest(null);
      });
    return () => {
      active = false;
    };
  }, [selectedSiteId, lastEvent]);

  const loadSites = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchNocSites();
      setSites(data);
      setSelectedSite((prev) => {
        if (!prev) return data[0] ?? null;
        return data.find((s) => s.id === prev.id) ?? data[0] ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSites();
    const poll = window.setInterval(() => {
      void loadSites();
    }, 30_000);
    return () => window.clearInterval(poll);
  }, [loadSites]);

  useEffect(() => {
    if (lastEvent) {
      void loadSites();
    }
  }, [lastEvent, loadSites]);

  const filteredSites = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sites.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        (s.rustdeskId ?? "").toLowerCase().includes(q)
      );
    });
  }, [sites, statusFilter, search]);

  const counts = useMemo(
    () => ({
      ALL: sites.length,
      NORMAL: sites.filter((s) => s.status === "NORMAL").length,
      NEEDS_ATTENTION: sites.filter((s) => s.status === "NEEDS_ATTENTION")
        .length,
    }),
    [sites],
  );

  useEffect(() => {
    setVerifyNotesInput(selectedSite?.verificationNotes ?? "");
  }, [selectedSite]);

  const handlePingHeartbeat = async (
    site: VideotronSiteDto,
    nextStatus?: SiteStatus,
  ) => {
    try {
      await triggerSiteHeartbeat(site.id, {
        status: nextStatus ?? site.status,
      });
      setFeedback(`Heartbeat "${site.name}" diperbarui.`);
      await loadSites();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal ping heartbeat.");
    }
  };

  const handleVerifySite = async (
    site: VideotronSiteDto,
    decision: "VERIFIED" | "NEEDS_REVISION",
  ) => {
    const notes = verifyNotesInput.trim();
    if (decision === "NEEDS_REVISION" && !notes) {
      setError(
        "Catatan verifikasi wajib diisi jika hasil NOC PIC dinilai Belum Sesuai.",
      );
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      await verifyNocSite(site.id, {
        verificationStatus: decision,
        verificationNotes: notes || undefined,
      });
      setFeedback(
        decision === "VERIFIED"
          ? `Site NOC "${site.name}" terverifikasi Sesuai.`
          : `Site NOC "${site.name}" ditandai Belum Sesuai untuk diperbaiki PIC.`,
      );
      await loadSites();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memverifikasi site NOC.",
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e7ec] bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari site, kota, atau ID RustDesk..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs focus:border-[#f25f22] focus:bg-white focus:outline-none"
            />
          </div>

          <FilterDropdown
            size="md"
            icon={Activity}
            ariaLabel="Filter status site NOC"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "ALL", label: `Semua (${counts.ALL})`, icon: Activity },
              { value: "NORMAL", label: `NORMAL (${counts.NORMAL})`, icon: CheckCircle2 },
              {
                value: "NEEDS_ATTENTION",
                label: `NEEDS_ATTENTION (${counts.NEEDS_ATTENTION})`,
                icon: AlertTriangle,
              },
            ]}
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${viewMode === "map" ? "bg-white text-[#f25f22] shadow-2xs" : "text-slate-500"
                }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Map</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("wall")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${viewMode === "wall" ? "bg-white text-[#f25f22] shadow-2xs" : "text-slate-500"
                }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Wall 2×2</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${viewMode === "list" ? "bg-white text-[#f25f22] shadow-2xs" : "text-slate-500"
                }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
          </div>

          {canManageCctv && (
            <Link
              href="/portal/noc/sites/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#f25f22] px-3 py-2 text-xs font-semibold text-white hover:bg-[#dc4f14]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Site</span>
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Main Split: Indonesia Map / List + Right Site Inspector */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="flex flex-col lg:col-span-8">
          {viewMode === "map" ? (
            <div className="relative min-h-[560px] flex-1 overflow-hidden rounded-2xl border border-[#e4e7ec] bg-white p-2">
              <div className="pointer-events-none absolute top-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#e4e7ec] bg-white/95 px-4 py-1.5 text-[11px] font-semibold text-[#141c27] shadow-md backdrop-blur-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Indonesia Archipelago NOC</span>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-[#f25f22]">
                  {counts.ALL} Sites
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-emerald-700">
                  {counts.ALL > 0
                    ? `${Math.round((counts.NORMAL / counts.ALL) * 100)}% Normal`
                    : "100%"}
                </span>
              </div>
              <NocIndonesiaMap
                sites={filteredSites}
                selectedSite={selectedSite}
                onSelectSite={setSelectedSite}
              />
            </div>
          ) : viewMode === "wall" ? (
            <div
              className={`grid content-start gap-4 ${filteredSites.slice(0, 4).length === 1 ? "grid-cols-1" : "sm:grid-cols-2"}`}
            >
              {filteredSites.slice(0, 4).map((site) => (
                <div
                  key={site.id}
                  onClick={() => setSelectedSite(site)}
                  className={`cursor-pointer rounded-2xl bg-white p-3.5 ring-1 transition-shadow hover:shadow-md ${selectedSite?.id === site.id
                    ? "ring-2 ring-[#f25f22]"
                    : "ring-slate-900/[0.06]"
                    }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#141c27]">
                        {site.name}
                      </p>
                      <p className="truncate text-[11px] text-[#555d68]">
                        {site.location}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${site.status === "NORMAL"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                        }`}
                    >
                      {site.status}
                    </span>
                  </div>
                  <CctvHlsPlayer
                    hlsUrl={site.hlsUrl ?? site.streamUrls?.hlsUrl ?? null}
                    webrtcUrl={site.webrtcUrl ?? site.streamUrls?.webrtcUrl ?? null}
                    siteName={site.name}
                    onConfigure={
                      canManageCctv ? () => setCctvModalSite(site) : undefined
                    }
                    configureLabel="Add Path CCTV"
                  />
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PcStatusBadge site={site} nowMs={nowMs} compact />
                      <span className="font-mono text-[#555d68]">
                        RustDesk: {site.rustdeskId ?? "—"}
                      </span>
                    </div>
                    <Link
                      href={`/portal/noc/${site.id}`}
                      className="shrink-0 font-semibold text-[#f25f22] hover:underline"
                    >
                      Detail Site →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#e4e7ec] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Site</th>
                    <th className="px-4 py-3">Koordinat</th>
                    <th className="px-4 py-3">RustDesk ID</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSites.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedSite(s)}
                      className={`cursor-pointer hover:bg-slate-50 ${selectedSite?.id === s.id ? "bg-[#eff4ff]/70" : ""
                        }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#141c27]">{s.name}</p>
                        <p className="text-[11px] text-slate-500">{s.location}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        <p>{s.rustdeskId ?? "—"}</p>
                        <div className="mt-1">
                          <PcStatusBadge site={s} nowMs={nowMs} compact />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${s.status === "NORMAL"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                            }`}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Site Inspector */}
        <div className="rounded-xl border border-[#e4e7ec] bg-white p-5 lg:col-span-4">
          {!selectedSite ? (
            <div className="py-16 text-center text-xs text-slate-400">
              Pilih titik videotron pada peta untuk melihat detail CCTV &
              RustDesk.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${selectedSite.status === "NORMAL"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                        }`}
                    >
                      {selectedSite.status}
                    </span>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${selectedSite.verificationStatus === "VERIFIED"
                        ? "bg-emerald-50 text-emerald-700"
                        : selectedSite.verificationStatus === "NEEDS_REVISION"
                          ? "bg-red-50 text-red-700"
                          : "bg-amber-50 text-amber-700"
                        }`}
                    >
                      {selectedSite.verificationStatus === "VERIFIED"
                        ? "Verifikasi: Sesuai"
                        : selectedSite.verificationStatus === "NEEDS_REVISION"
                          ? "Belum Sesuai"
                          : "Menunggu Verifikasi"}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-base font-extrabold text-[#141c27]">
                    {selectedSite.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedSite.location}
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600">
                Lat/Lng: {selectedSite.latitude.toFixed(4)},{" "}
                {selectedSite.longitude.toFixed(4)}
              </div>

              {/* 1. PC Heartbeat */}
              <div className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-bold text-slate-500">
                    1. PC HEARTBEAT STATUS
                  </span>
                  <PcStatusBadge site={selectedSite} nowMs={nowMs} />
                </div>
                <p className="mt-1.5 font-semibold text-[#141c27]">
                  {selectedSite.lastHeartbeatAt
                    ? `Aktif ${formatHeartbeatAge(selectedSite, nowMs)} (${new Date(selectedSite.lastHeartbeatAt).toLocaleString("id-ID")})`
                    : "Menunggu sinyal heartbeat agent PC"}
                </p>
                {canManageCctv && (
                  <button
                    type="button"
                    onClick={() => setRustdeskModalSite(selectedSite)}
                    className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#f25f22] hover:underline"
                  >
                    <Settings2 className="h-3 w-3" />
                    <span>
                      {selectedSite.rustdeskId
                        ? "Atur RustDesk & Agent Monitor"
                        : "Setup RustDesk & Agent PC"}
                    </span>
                  </button>
                )}
              </div>

              {/* Operational Doctrine Note */}
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-[11.5px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <p>
                  <strong>Doktrin NOC:</strong> PC Online tidak menjamin Layar
                  LED Normal. Selalu verifikasi output fisik melalui CCTV di
                  bawah.
                </p>
              </div>

              {/* 2. Live CCTV Player */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10.5px] font-bold text-slate-500">
                    2. LED SCREEN VISUAL VERIFICATION (CCTV)
                  </p>
                  {canManageCctv && (
                    <button
                      type="button"
                      onClick={() => setCctvModalSite(selectedSite)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#f25f22] hover:underline"
                    >
                      <Settings2 className="h-3 w-3" />
                      <span>{selectedSite.cctvUrl ? "Edit Path CCTV" : "Add Path CCTV"}</span>
                    </button>
                  )}
                </div>
                <CctvHlsPlayer
                  hlsUrl={selectedSite.hlsUrl ?? selectedSite.streamUrls?.hlsUrl ?? null}
                  webrtcUrl={selectedSite.webrtcUrl ?? selectedSite.streamUrls?.webrtcUrl ?? null}
                  siteName={selectedSite.name}
                  onConfigure={
                    canManageCctv ? () => setCctvModalSite(selectedSite) : undefined
                  }
                  configureLabel="Add Path CCTV"
                />
              </div>

              {/* 3. Daftar Perangkat Terpasang (Project Manifest) */}
              <div className="space-y-2">
                <p className="font-mono text-[10.5px] font-bold text-slate-500">
                  3. DAFTAR PERANGKAT TERPASANG (PROJECT MANIFEST)
                </p>
                <SiteManifestPanel
                  manifest={selectedManifest ?? undefined}
                  compact
                />
              </div>

              {/* Related Tickets */}
              {selectedSite.tickets && selectedSite.tickets.length > 0 && (
                <div className="space-y-1.5 rounded-xl bg-[#f8f9ff] p-3 text-xs ring-1 ring-slate-900/[0.05]">
                  <p className="font-mono text-[10px] font-bold text-[#555d68] uppercase">
                    Tiket Aktif Pada Site ({selectedSite.tickets.length})
                  </p>
                  {selectedSite.tickets.slice(0, 3).map((t) => (
                    <Link
                      key={t.id}
                      href="/portal/tickets?type=NOC_INTERNAL"
                      className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[11px] hover:text-[#f25f22]"
                    >
                      <span className="truncate font-semibold">{t.title}</span>
                      <span className="ml-2 shrink-0 rounded bg-red-50 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-red-700">
                        {t.status}
                      </span>
                    </Link>
                  ))}
                </div>
              )}

              {/* Action Buttons: One-Click RustDesk + Ticket + Status Toggle */}
              <div className="space-y-2 pt-1">
                {selectedSite.rustdeskUri ? (
                  <div className="space-y-2">
                    <a
                      href={selectedSite.rustdeskUri}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f25f22] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#dc4f14]"
                    >
                      <Monitor className="h-4 w-4" />
                      <span>
                        One-Click RustDesk ({selectedSite.rustdeskId})
                      </span>
                    </a>
                    {selectedSite.rustdeskPassword && (
                      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#f8f9ff] px-3 py-2 text-[11px]">
                        <span className="font-semibold text-[#555d68]">
                          Password Unattended:
                        </span>
                        <RustdeskPasswordCopyButton
                          password={selectedSite.rustdeskPassword}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 py-2 text-center text-[11px] text-slate-400">
                    RustDesk ID belum diatur untuk site ini
                  </div>
                )}

                {isPic && (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`/portal/tickets/new?siteId=${selectedSite.id}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#141c27] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      <span>Buat Tiket</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        void handlePingHeartbeat(
                          selectedSite,
                          selectedSite.status === "NORMAL"
                            ? "NEEDS_ATTENTION"
                            : "NORMAL",
                        )
                      }
                      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${selectedSite.status === "NORMAL"
                        ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>
                        {selectedSite.status === "NORMAL"
                          ? "Flag Gangguan"
                          : "Set Normal"}
                      </span>
                    </button>
                  </div>
                )}

                {isAdminReviewer && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-[#f8f9ff] p-3">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#141c27]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#f25f22]" />
                      <span>Verifikasi Hasil NOC PIC</span>
                    </p>
                    <textarea
                      rows={2}
                      value={verifyNotesInput}
                      onChange={(e) => setVerifyNotesInput(e.target.value)}
                      placeholder="Catatan verifikasi (wajib diisi jika Belum Sesuai)..."
                      className="w-full rounded-lg border border-slate-200 bg-white p-2 text-[11px] focus:border-[#f25f22] focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() =>
                          void handleVerifySite(selectedSite, "VERIFIED")
                        }
                        className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Sudah Sesuai</span>
                      </button>
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() =>
                          void handleVerifySite(selectedSite, "NEEDS_REVISION")
                        }
                        className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Belum Sesuai</span>
                      </button>
                    </div>
                  </div>
                )}

                <Link
                  href={`/portal/noc/${selectedSite.id}`}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-[#f8f9ff] px-3 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>
                    {isAdminReviewer
                      ? "Buka Detail Site & Verifikasi"
                      : "Buka Detail Site & Path CCTV"}
                  </span>
                </Link>

                {canManageCctv && (
                  <button
                    type="button"
                    onClick={() => setDeleteModalSite(selectedSite)}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus Titik NOC</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {cctvModalSite && canManageCctv && (
        <CctvPathModal
          site={cctvModalSite}
          onClose={() => setCctvModalSite(null)}
          onSaved={async (updated) => {
            setFeedback(`Path CCTV untuk "${updated.name}" berhasil diperbarui.`);
            await loadSites();
          }}
        />
      )}

      {deleteModalSite && canManageCctv && (
        <DeleteSiteModal
          site={deleteModalSite}
          onClose={() => setDeleteModalSite(null)}
          onDeleted={async (deleted) => {
            setError(null);
            setFeedback(`Titik "${deleted.name}" berhasil dihapus.`);
            setSelectedSite((prev) => (prev?.id === deleted.id ? null : prev));
            await loadSites();
          }}
        />
      )}

      {rustdeskModalSite && canManageCctv && (
        <RustdeskAgentModal
          site={rustdeskModalSite}
          onClose={() => setRustdeskModalSite(null)}
          onUpdated={async (_updated, msg) => {
            setError(null);
            if (msg) setFeedback(msg);
            await loadSites();
          }}
        />
      )}
    </div>
  );
}

export default function NocPage() {
  return (
    <PortalShell
      title="NOC Videotron Map"
      allowedRoles={["SUPER_ADMIN", "ADMIN", "PIC"]}
    >
      <NocMonitoringContent />
    </PortalShell>
  );
}
