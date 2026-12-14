"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Monitor,
  RefreshCw,
  Save,
  ShieldCheck,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { CctvHlsPlayer } from "@/components/portal/cctv-hls-player";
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
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  fetchNocSiteById,
  triggerSiteHeartbeat,
  updateNocSiteCctv,
  verifyNocSite,
  type SiteStatus,
  type VideotronSiteDto,
} from "@/lib/portal-api";

const NocIndonesiaMap = dynamic(
  () => import("@/components/portal/noc-indonesia-map"),
  { ssr: false },
);

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

function NocSiteDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const siteId = params.id;
  const { user, lastEvent } = usePortalContext();
  const isPic = user.role === "PIC";
  const canManageCctv =
    user.role === "PIC" || user.role === "SUPER_ADMIN";
  const isAdminReviewer =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [site, setSite] = useState<VideotronSiteDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [cctvInput, setCctvInput] = useState("");
  const cctvInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [verifyNotesInput, setVerifyNotesInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [ticketFilter, setTicketFilter] = useState<"ALL" | "OPEN" | "RESOLVED">(
    "ALL",
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [rustdeskModalOpen, setRustdeskModalOpen] = useState(false);
  const nowMs = useNowTick(15_000);

  const loadSite = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchNocSiteById(siteId);
      setSite(data);
      setCctvInput(data.cctvUrl ?? "");
      setVerifyNotesInput(data.verificationNotes ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data site.");
    } finally {
      setLoading(false);
    }
  }, [siteId]);

  useEffect(() => {
    void loadSite();
    const poll = window.setInterval(() => {
      void loadSite();
    }, 30_000);
    return () => window.clearInterval(poll);
  }, [loadSite]);

  useEffect(() => {
    if (lastEvent) void loadSite();
  }, [lastEvent, loadSite]);

  const handlePing = async (nextStatus?: SiteStatus) => {
    if (!site) return;
    setError(null);
    try {
      await triggerSiteHeartbeat(site.id, {
        status: nextStatus ?? site.status,
      });
      setFeedback("Heartbeat & status perangkat diperbarui.");
      await loadSite();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal ping perangkat.");
    }
  };

  const handleSaveCctv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site || !canManageCctv) return;
    setSaving(true);
    setError(null);
    try {
      await updateNocSiteCctv(site.id, cctvInput.trim() || null);
      setFeedback("Path / URL CCTV berhasil disimpan untuk site ini.");
      await loadSite();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan site.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleVerifySite = async (decision: "VERIFIED" | "NEEDS_REVISION") => {
    if (!site || !isAdminReviewer) return;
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
          ? "Kegiatan PIC pada site NOC ini berhasil diverifikasi Sesuai."
          : "Site NOC ditandai Belum Sesuai & dikembalikan ke PIC untuk perbaikan.",
      );
      await loadSite();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memverifikasi site NOC.",
      );
    } finally {
      setVerifying(false);
    }
  };

  const focusCctvSettings = () => {
    document
      .getElementById("pengaturan-site")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      cctvInputRef.current?.focus();
    }, 250);
  };

  if (loading && !site) {
    return (
      <div className="py-16 text-center text-xs text-[#555d68]">
        Memuat telemetri site videotron...
      </div>
    );
  }

  if (!site) {
    return (
      <div className="py-16 text-center text-xs text-red-600">
        {error ?? "Site NOC tidak ditemukan."}
      </div>
    );
  }

  const siteTickets = (site.tickets ?? []).filter((t) => {
    if (ticketFilter === "ALL") return true;
    if (ticketFilter === "OPEN") return t.status !== "RESOLVED";
    return t.status === "RESOLVED";
  });

  return (
    <div className="space-y-5">
      {/* Top Header (Frame 31:1500) */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/portal/noc/sites"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#555d68] hover:text-[#f25f22]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Daftar Site NOC</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
              {site.name}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${site.status === "NORMAL"
                ? "bg-emerald-100 text-emerald-700"
                : "bg-red-100 text-red-700"
                }`}
            >
              {site.status}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${site.verificationStatus === "VERIFIED"
                ? "bg-emerald-100 text-emerald-800"
                : site.verificationStatus === "NEEDS_REVISION"
                  ? "bg-red-100 text-red-700"
                  : "bg-amber-100 text-amber-800"
                }`}
            >
              {site.verificationStatus === "VERIFIED"
                ? "✓ Verifikasi: Sesuai"
                : site.verificationStatus === "NEEDS_REVISION"
                  ? "! Verifikasi: Belum Sesuai"
                  : "⏳ Menunggu Verifikasi Admin"}
            </span>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#555d68]">
            <MapPin className="h-3.5 w-3.5 text-[#f25f22]" />
            <span>{site.location}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPic && (
            <>
              <button
                type="button"
                onClick={() => void handlePing()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Ping Device</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handlePing(
                    site.status === "NORMAL" ? "NEEDS_ATTENTION" : "NORMAL",
                  )
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${site.status === "NORMAL"
                  ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
              >
                <span>
                  {site.status === "NORMAL"
                    ? "Flag Gangguan"
                    : "Pulihkan Status NORMAL"}
                </span>
              </button>
            </>
          )}
          {site.rustdeskUri && (
            <VisitigaButton asChild size="sm">
              <a href={site.rustdeskUri}>
                <Monitor className="h-3.5 w-3.5" />
                <span>One-Click RustDesk</span>
              </a>
            </VisitigaButton>
          )}
          {canManageCctv && (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus Titik</span>
            </button>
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
      {site.verificationStatus === "NEEDS_REVISION" && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <p className="font-bold">
            Perlu Revisi PIC — Konfigurasi site/CCTV ini ditandai Belum Sesuai
            oleh Admin
          </p>
          {site.verificationNotes && (
            <p className="mt-1 text-red-700">
              Catatan Admin: {site.verificationNotes}
            </p>
          )}
          {site.verifiedBy && (
            <p className="mt-1 font-mono text-[10.5px] text-red-600">
              Oleh {site.verifiedBy.name}
              {site.verifiedAt
                ? ` · ${new Date(site.verifiedAt).toLocaleString("id-ID")}`
                : ""}
            </p>
          )}
        </div>
      )}

      {/* Main 12-Col Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left 7 cols: Heartbeat Telemetry + CCTV Live Preview */}
        <div className="space-y-5 lg:col-span-7">
          <div className={cardClass}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#f25f22]" />
                <h2 className="text-sm font-bold text-[#141c27]">
                  PC Heartbeat Telemetry
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <PcStatusBadge site={site} nowMs={nowMs} />
                {canManageCctv && (
                  <button
                    type="button"
                    onClick={() => setRustdeskModalOpen(true)}
                    className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                  >
                    Atur RustDesk &amp; Agent
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="text-[11px] text-[#555d68]">Last Heartbeat</p>
                <p className="mt-1 font-mono text-xs font-bold text-[#141c27]">
                  {site.lastHeartbeatAt
                    ? `${formatHeartbeatAge(site, nowMs)} (${new Date(site.lastHeartbeatAt).toLocaleString("id-ID")})`
                    : "Belum ada ping masuk"}
                </p>
              </div>
              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="text-[11px] text-[#555d68]">
                  Remote Access (RustDesk)
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-[#f25f22]">
                  {site.rustdeskId ?? "Belum dikonfigurasi"}
                </p>
                {site.rustdeskPassword && (
                  <div className="mt-1.5">
                    <RustdeskPasswordCopyButton
                      password={site.rustdeskPassword}
                    />
                  </div>
                )}
                {typeof site.liveHeartbeat?.rustdeskRunning === "boolean" && (
                  <p className="mt-0.5 font-mono text-[10px] text-[#555d68]">
                    Aplikasi RustDesk:{" "}
                    <span
                      className={
                        site.liveHeartbeat.rustdeskRunning
                          ? "font-bold text-emerald-700"
                          : "font-bold text-amber-700"
                      }
                    >
                      {site.liveHeartbeat.rustdeskRunning ? "RUNNING" : "STOPPED"}
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-[11.5px] text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <strong>Doktrin NOC:</strong> PC Online tidak menjamin Layar LED
                Normal. Selalu verifikasi output visual layar melalui stream CCTV
                di bawah.
              </p>
            </div>
          </div>

          <div className={cardClass}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#141c27]">
                CCTV Live Preview (MediaMTX Sub-Stream)
              </h2>
            </div>
            <CctvHlsPlayer
              hlsUrl={site.hlsUrl ?? site.streamUrls?.hlsUrl ?? null}
              webrtcUrl={site.webrtcUrl ?? site.streamUrls?.webrtcUrl ?? null}
              siteName={site.name}
              onConfigure={canManageCctv ? focusCctvSettings : undefined}
              configureLabel="Atur Path CCTV"
            />
          </div>
        </div>

        {/* Right 5 cols: Site Information + Coordinate Editor */}
        <div className="space-y-5 lg:col-span-5">
          <div className={cardClass}>
            <h2 className="mb-3 text-sm font-bold text-[#141c27]">
              Site Information
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  SITE ID
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#141c27]">
                  {site.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  RUSTDESK ID
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#141c27]">
                  {site.rustdeskId ?? "—"}
                </p>
              </div>
              <div className="col-span-2">
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  STREAM PATH / CCTV URL
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[#555d68]">
                  {site.cctvUrl ?? "Belum dikonfigurasi"}
                </p>
              </div>
            </div>
          </div>

          {isAdminReviewer && (
            <div className={`${cardClass} space-y-3.5 border border-slate-200`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#f25f22]" />
                  <h2 className="text-sm font-bold text-[#141c27]">
                    Verifikasi Kegiatan PIC (NOC)
                  </h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${site.verificationStatus === "VERIFIED"
                    ? "bg-emerald-100 text-emerald-800"
                    : site.verificationStatus === "NEEDS_REVISION"
                      ? "bg-red-100 text-red-700"
                      : "bg-amber-100 text-amber-800"
                    }`}
                >
                  {site.verificationStatus === "VERIFIED"
                    ? "SESUAI"
                    : site.verificationStatus === "NEEDS_REVISION"
                      ? "BELUM SESUAI"
                      : "MENUNGGU VERIFIKASI"}
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-[#555d68]">
                Sisi Admin hanya meninjau titik lokasi, koordinat, serta feed
                CCTV yang telah diatur PIC untuk memverifikasi kesesuaiannya.
              </p>

              {site.verifiedBy && (
                <div className="rounded-xl bg-[#f8f9ff] px-3 py-2 text-[11px] text-[#555d68]">
                  <p>
                    Terakhir diverifikasi oleh{" "}
                    <strong className="text-[#141c27]">
                      {site.verifiedBy.name}
                    </strong>{" "}
                    {site.verifiedAt
                      ? `(${new Date(site.verifiedAt).toLocaleString("id-ID")})`
                      : ""}
                  </p>
                  {site.verificationNotes && (
                    <p className="mt-0.5 text-[#141c27]">
                      Catatan: {site.verificationNotes}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#141c27]">
                    Catatan Verifikasi (wajib diisi jika Belum Sesuai)
                  </label>
                  <textarea
                    rows={2}
                    value={verifyNotesInput}
                    onChange={(e) => setVerifyNotesInput(e.target.value)}
                    placeholder="Tuliskan hasil verifikasi site/CCTV atau instruksi perbaikan untuk PIC..."
                    className="w-full rounded-xl bg-[#eff4ff] p-2.5 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleVerifySite("VERIFIED")}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Sudah Sesuai</span>
                  </button>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleVerifySite("NEEDS_REVISION")}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Belum Sesuai</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          <div id="pengaturan-site" className={`${cardClass} space-y-3.5`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#141c27]">
                Lokasi Peta &amp; Path CCTV
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${site.cctvUrl
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
                  }`}
              >
                {site.cctvUrl ? "CCTV Terkonfigurasi" : "CCTV Belum Diatur"}
              </span>
            </div>
            <div className="h-44 overflow-hidden rounded-xl border border-[#e4e7ec]">
              <NocIndonesiaMap
                sites={[site]}
                selectedSite={site}
                onSelectSite={() => { }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[#f8f9ff] px-3 py-2">
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  LATITUDE
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#141c27]">
                  {site.latitude.toFixed(6)}
                </p>
              </div>
              <div className="rounded-lg bg-[#f8f9ff] px-3 py-2">
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  LONGITUDE
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#141c27]">
                  {site.longitude.toFixed(6)}
                </p>
              </div>
            </div>

            {canManageCctv ? (
              <form
                onSubmit={handleSaveCctv}
                className="space-y-3 border-t border-slate-100 pt-3"
              >
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#141c27]">
                    Path MediaMTX / URL HTTPS HLS
                  </label>
                  <input
                    ref={cctvInputRef}
                    type="text"
                    value={cctvInput}
                    onChange={(e) => setCctvInput(e.target.value)}
                    placeholder="nvr-01 atau https://xxxx.trycloudflare.com/nvr-01/index.m3u8"
                    className="h-9 w-full rounded-lg bg-[#eff4ff] px-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-[10.5px] text-[#555d68]">
                    Isi URL HLS HTTPS (mis.{" "}
                    <span className="font-mono">https://xxxx.trycloudflare.com/nvr-01/index.m3u8</span>)
                    atau slug path MediaMTX (<span className="font-mono">nvr-01</span>).
                  </p>
                </div>

                {(site.hlsUrl ?? site.streamUrls?.hlsUrl) && (
                  <div className="rounded-lg bg-[#f8f9ff] px-3 py-2 text-[10.5px] text-[#555d68]">
                    <p className="font-semibold text-[#141c27]">
                      Endpoint Stream Aktif:
                    </p>
                    <p className="mt-0.5 truncate font-mono">
                      HLS: {site.hlsUrl ?? site.streamUrls?.hlsUrl}
                    </p>
                    {(site.webrtcUrl ?? site.streamUrls?.webrtcUrl) && (
                      <p className="truncate font-mono">
                        WebRTC: {site.webrtcUrl ?? site.streamUrls?.webrtcUrl}
                      </p>
                    )}
                  </div>
                )}

                <VisitigaButton
                  type="submit"
                  size="sm"
                  disabled={saving}
                  className="w-full"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? "Menyimpan..." : "Simpan Path CCTV"}</span>
                </VisitigaButton>
              </form>
            ) : (
              <div className="space-y-2 border-t border-slate-100 pt-3 text-[11px] text-[#555d68]">
                {(site.hlsUrl ?? site.streamUrls?.hlsUrl) && (
                  <div className="rounded-lg bg-[#f8f9ff] px-3 py-2">
                    <p className="font-semibold text-[#141c27]">
                      Endpoint Stream Aktif:
                    </p>
                    <p className="mt-0.5 truncate font-mono">
                      HLS: {site.hlsUrl ?? site.streamUrls?.hlsUrl}
                    </p>
                    {(site.webrtcUrl ?? site.streamUrls?.webrtcUrl) && (
                      <p className="truncate font-mono">
                        WebRTC: {site.webrtcUrl ?? site.streamUrls?.webrtcUrl}
                      </p>
                    )}
                  </div>
                )}
                <p className="rounded-lg bg-[#f8f9ff] px-3 py-2">
                  Pengisian titik lokasi dan path CCTV hanya dilakukan oleh PIC
                  atau Super Admin. Admin hanya memverifikasi hasil kegiatan PIC.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Daftar Perangkat Terpasang (Project Manifest & Asal Gudang) */}
      <div className={`${cardClass} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4e7ec] pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#141c27]">
              Daftar Perangkat Terpasang (Project Manifest)
            </h2>
            <p className="text-[11px] text-[#555d68]">
              Menampilkan seluruh Hardcase (beserta isi kabinet) dan unit perangkat beserta asal gudang cabangnya.
            </p>
          </div>
          {site.projectManifest && (
            <span className="rounded-full bg-[#fff4ef] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#f25f22]">
              {site.projectManifest.totalUnits} unit aktif
            </span>
          )}
        </div>
        <SiteManifestPanel manifest={site.projectManifest} />
      </div>

      {/* Bottom: Related NOC Tickets */}
      <div className={`${cardClass} overflow-hidden p-0`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4e7ec] px-5 py-4">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-[#f25f22]" />
            <h2 className="text-sm font-bold text-[#141c27]">
              Related NOC Tickets ({siteTickets.length})
            </h2>
          </div>
          <FilterDropdown
            icon={Ticket}
            ariaLabel="Filter status tiket site"
            value={ticketFilter}
            onChange={setTicketFilter}
            options={[
              { value: "ALL", label: "Semua Status", icon: Ticket },
              { value: "OPEN", label: "OPEN", icon: AlertTriangle },
              { value: "RESOLVED", label: "RESOLVED", icon: CheckCircle2 },
            ]}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
              <tr>
                <th className="px-5 py-3">Ticket ID</th>
                <th className="px-5 py-3">Judul Gangguan</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">PIC</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {siteTickets.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-slate-400"
                  >
                    Belum ada tiket gangguan tercatat untuk site ini.
                  </td>
                </tr>
              ) : (
                siteTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[#fafbfd]">
                    <td className="px-5 py-3 font-mono font-bold text-[#f25f22]">
                      TKT-{t.id.slice(0, 6).toUpperCase()}
                    </td>
                    <td className="px-5 py-3 font-semibold text-[#141c27]">
                      {t.title}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${t.status === "RESOLVED"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-[#fff4ef] text-[#f25f22]"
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
                        className="font-semibold text-[#f25f22] hover:underline"
                      >
                        Buka Detail →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {deleteModalOpen && canManageCctv && (
        <DeleteSiteModal
          site={site}
          onClose={() => setDeleteModalOpen(false)}
          onDeleted={() => {
            router.push("/portal/noc");
          }}
        />
      )}

      {rustdeskModalOpen && canManageCctv && (
        <RustdeskAgentModal
          site={site}
          onClose={() => setRustdeskModalOpen(false)}
          onUpdated={async (_updated, msg) => {
            if (msg) setFeedback(msg);
            await loadSite();
          }}
        />
      )}
    </div>
  );
}

export default function NocSiteDetailPage() {
  return (
    <PortalShell
      title="Detail Site NOC"
      allowedRoles={["SUPER_ADMIN", "ADMIN", "PIC"]}
    >
      <NocSiteDetailContent />
    </PortalShell>
  );
}
