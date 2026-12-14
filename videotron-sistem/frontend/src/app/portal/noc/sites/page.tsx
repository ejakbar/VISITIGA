"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  Monitor,
  Plus,
  Search,
  Trash2,
  Video,
} from "lucide-react";
import { CctvPathModal } from "@/components/portal/cctv-path-modal";
import { DeleteSiteModal } from "@/components/portal/delete-site-modal";
import {
  formatHeartbeatAge,
  PcStatusBadge,
  useNowTick,
} from "@/components/portal/pc-status-badge";
import { RustdeskAgentModal } from "@/components/portal/rustdesk-agent-modal";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { KebabMenu } from "@/components/ui/kebab-menu";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  fetchNocSites,
  triggerSiteHeartbeat,
  type SiteStatus,
  type VideotronSiteDto,
} from "@/lib/portal-api";

const cardClass =
  "rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

function SiteRowKebab({
  site,
  onConfigureCctv,
  onConfigureRustdesk,
  onToggleStatus,
  onDeleteSite,
}: {
  site: VideotronSiteDto;
  onConfigureCctv: (s: VideotronSiteDto) => void;
  onConfigureRustdesk: (s: VideotronSiteDto) => void;
  onToggleStatus: (s: VideotronSiteDto) => void;
  onDeleteSite: (s: VideotronSiteDto) => void;
}) {
  return (
    <KebabMenu
      ariaLabel="Aksi site"
      items={[
        {
          label: "Detail Site & CCTV",
          icon: Eye,
          href: `/portal/noc/${site.id}`,
        },
        {
          label: site.cctvUrl ? "Edit Path CCTV" : "Add Path CCTV",
          icon: Video,
          onClick: () => onConfigureCctv(site),
        },
        {
          label: "Atur RustDesk & Agent",
          icon: Monitor,
          onClick: () => onConfigureRustdesk(site),
        },
        ...(site.rustdeskUri
          ? [
            {
              label: "One-Click RustDesk",
              icon: Monitor,
              externalHref: site.rustdeskUri,
            },
          ]
          : []),
        {
          label:
            site.status === "NORMAL" ? "Flag NEEDS_ATTENTION" : "Set NORMAL",
          icon: Activity,
          onClick: () => onToggleStatus(site),
        },
        {
          label: "Hapus Titik",
          icon: Trash2,
          danger: true,
          onClick: () => onDeleteSite(site),
        },
      ]}
    />
  );
}

function NocSitesDirectoryContent() {
  const { user, lastEvent } = usePortalContext();
  const canManageSite = user.role === "PIC" || user.role === "SUPER_ADMIN";
  const isAdminReviewer = user.role === "ADMIN";

  const [sites, setSites] = useState<VideotronSiteDto[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SiteStatus | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [cctvModalSite, setCctvModalSite] = useState<VideotronSiteDto | null>(null);
  const [deleteModalSite, setDeleteModalSite] = useState<VideotronSiteDto | null>(null);
  const [rustdeskModalSite, setRustdeskModalSite] = useState<VideotronSiteDto | null>(null);
  const nowMs = useNowTick(15_000);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSites = useCallback(async () => {
    try {
      const list = await fetchNocSites();
      setSites(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadSites();
  }, [loadSites]);

  useEffect(() => {
    if (lastEvent) void loadSites();
  }, [lastEvent, loadSites]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const filtered = useMemo(() => {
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

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleToggleStatus = async (s: VideotronSiteDto) => {
    try {
      await triggerSiteHeartbeat(s.id, {
        status: s.status === "NORMAL" ? "NEEDS_ATTENTION" : "NORMAL",
      });
      setFeedback(`Status site "${s.name}" diperbarui.`);
      await loadSites();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal update status.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Daftar Titik Videotron NOC
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            {isAdminReviewer
              ? "Tinjau konfigurasi titik, koordinat, dan stream CCTV PIC serta verifikasi kesesuaiannya."
              : "Kelola seluruh titik videotron, koordinat GIS, ID RustDesk, dan stream CCTV MediaMTX."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManageSite && (
            <VisitigaButton asChild size="sm">
              <Link href="/portal/noc/sites/new">
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Site</span>
              </Link>
            </VisitigaButton>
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

      <div
        className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-3.5`}
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama site, lokasi, atau RustDesk ID..."
            className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
          />
        </div>

        <FilterDropdown
          size="md"
          icon={Activity}
          ariaLabel="Filter status site NOC"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "ALL", label: "Semua Status", icon: Activity },
            { value: "NORMAL", label: "NORMAL", icon: CheckCircle2 },
            { value: "NEEDS_ATTENTION", label: "NEEDS_ATTENTION", icon: AlertTriangle },
          ]}
        />
      </div>

      <div className={`${cardClass} flex flex-col overflow-visible`}>
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
              <tr>
                <th className="px-5 py-3">Nama Site</th>
                <th className="px-5 py-3">Koordinat</th>
                <th className="px-5 py-3">CCTV</th>
                <th className="px-5 py-3">RustDesk ID</th>
                <th className="px-5 py-3">Heartbeat</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-slate-400"
                  >
                    Tidak ada titik NOC yang sesuai filter.
                  </td>
                </tr>
              ) : (
                paged.map((s) => (
                  <tr key={s.id} className="hover:bg-[#fafbfd]">
                    <td className="px-5 py-3">
                      <Link
                        href={`/portal/noc/${s.id}`}
                        className="font-bold text-[#141c27] hover:text-[#f25f22]"
                      >
                        {s.name}
                      </Link>
                      <p className="text-[11px] text-[#555d68]">{s.location}</p>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-[#555d68]">
                      {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${s.cctvUrl
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                          }`}
                      >
                        {s.cctvUrl ? "Terkonfigurasi" : "Belum Diatur"}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] font-semibold">
                      {s.rustdeskId ?? "—"}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <PcStatusBadge site={s} nowMs={nowMs} />
                        <span className="font-mono text-[10.5px] text-[#555d68]">
                          {formatHeartbeatAge(s, nowMs)}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${s.status === "NORMAL"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                            }`}
                        >
                          {s.status}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold ${s.verificationStatus === "VERIFIED"
                            ? "bg-emerald-50 text-emerald-700"
                            : s.verificationStatus === "NEEDS_REVISION"
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-700"
                            }`}
                        >
                          {s.verificationStatus === "VERIFIED"
                            ? "Verifikasi: Sesuai"
                            : s.verificationStatus === "NEEDS_REVISION"
                              ? "Verifikasi: Belum Sesuai"
                              : "Menunggu Verifikasi"}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canManageSite ? (
                        <SiteRowKebab
                          site={s}
                          onConfigureCctv={(site) => setCctvModalSite(site)}
                          onConfigureRustdesk={(site) => setRustdeskModalSite(site)}
                          onToggleStatus={(site) => void handleToggleStatus(site)}
                          onDeleteSite={(site) => setDeleteModalSite(site)}
                        />
                      ) : (
                        <Link
                          href={`/portal/noc/${s.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#f25f22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#dc4f14]"
                        >
                          <span>Verifikasi</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-[#e4e7ec] bg-[#fafbfd] px-5 py-3 text-xs text-[#555d68]">
          <span>
            Menampilkan {paged.length} dari {filtered.length} site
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

      {cctvModalSite && canManageSite && (
        <CctvPathModal
          site={cctvModalSite}
          onClose={() => setCctvModalSite(null)}
          onSaved={async (updated) => {
            setFeedback(`Path CCTV untuk "${updated.name}" berhasil disimpan.`);
            await loadSites();
          }}
        />
      )}

      {deleteModalSite && canManageSite && (
        <DeleteSiteModal
          site={deleteModalSite}
          onClose={() => setDeleteModalSite(null)}
          onDeleted={async (deleted) => {
            setError(null);
            setFeedback(`Titik "${deleted.name}" berhasil dihapus.`);
            await loadSites();
          }}
        />
      )}

      {rustdeskModalSite && canManageSite && (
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

export default function NocSitesPage() {
  return (
    <PortalShell
      title="Daftar Site NOC"
      allowedRoles={["SUPER_ADMIN", "ADMIN", "PIC"]}
    >
      <NocSitesDirectoryContent />
    </PortalShell>
  );
}
