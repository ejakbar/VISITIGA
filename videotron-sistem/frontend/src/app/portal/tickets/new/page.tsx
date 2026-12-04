"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  MapPin,
  Search,
  Ticket,
  Wrench,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { BRANCH_LABELS } from "@/lib/auth";
import {
  createNocTicket,
  fetchNocSites,
  fetchPicOptions,
  type PicOptionDto,
  type SiteStatus,
  type VideotronSiteDto,
} from "@/lib/portal-api";

const NocIndonesiaMap = dynamic(
  () => import("@/components/portal/noc-indonesia-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-xl bg-slate-100 text-xs font-medium text-slate-500">
        Memuat Peta Titik Videotron...
      </div>
    ),
  },
);

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

function NewNocTicketContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSiteId = searchParams.get("siteId");
  const { user } = usePortalContext();

  const [sites, setSites] = useState<VideotronSiteDto[]>([]);
  const [pics, setPics] = useState<PicOptionDto[]>([]);
  const [loadingSites, setLoadingSites] = useState(true);

  const [selectedSite, setSelectedSite] = useState<VideotronSiteDto | null>(null);
  const [mapSearch, setMapSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SiteStatus | "ALL">("ALL");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [picId, setPicId] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoadingSites(true);
      try {
        const canPickPic =
          user.role === "ADMIN" || user.role === "SUPER_ADMIN";
        const [siteList, picList] = await Promise.all([
          fetchNocSites().catch(() => []),
          canPickPic ? fetchPicOptions().catch(() => []) : Promise.resolve([]),
        ]);
        if (!mounted) return;
        setSites(siteList);
        setPics(picList);
        if (initialSiteId) {
          const matched = siteList.find((s) => s.id === initialSiteId);
          if (matched) setSelectedSite(matched);
        }
      } finally {
        if (mounted) setLoadingSites(false);
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [initialSiteId, user.role]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  const filteredMapSites = useMemo(() => {
    const q = mapSearch.trim().toLowerCase();
    return sites.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q)
      );
    });
  }, [sites, mapSearch, statusFilter]);

  const handleSelectPhoto = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedSite) {
      setError("Silakan klik salah satu titik videotron pada peta terlebih dahulu.");
      return;
    }
    if (!photoFile) {
      setError("Foto bukti kerusakan (.jpg/.png maks 5MB) wajib dilampirkan.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createNocTicket({
        title: title.trim(),
        description: description.trim(),
        siteId: selectedSite.id,
        picId: picId || undefined,
        photo: photoFile,
      });
      router.push(`/portal/tickets/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat tiket NOC.");
      setSubmitting(false);
    }
  };

  const backHref = user.role === "PIC" ? "/portal/pic" : "/portal/tickets";
  const canAssignPic = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#555d68] hover:text-[#f25f22]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali</span>
          </Link>
          <h1 className="mt-1.5 text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Buat Tiket Gangguan NOC
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Klik langsung titik videotron pada peta untuk memilih lokasi gangguan,
            lalu lampirkan foto bukti kondisi awal.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left 7 cols: Interactive Site Picker Map */}
        <div className={`${cardClass} flex flex-col space-y-3 lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Pilih Titik Videotron di Peta ({filteredMapSites.length})
              </h2>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#f8f9ff] p-1 text-[11px]">
              {(["ALL", "NORMAL", "NEEDS_ATTENTION"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    statusFilter === st
                      ? "bg-white text-[#f25f22] shadow-2xs"
                      : "text-[#555d68] hover:text-[#141c27]"
                  }`}
                >
                  {st === "ALL"
                    ? "Semua"
                    : st === "NORMAL"
                      ? "Normal"
                      : "Butuh Perhatian"}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={mapSearch}
              onChange={(e) => setMapSearch(e.target.value)}
              placeholder="Saring titik di peta berdasarkan nama site atau kota..."
              className="h-9 w-full rounded-xl bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="h-[420px] w-full overflow-hidden rounded-xl border border-[#e4e7ec]">
            {loadingSites ? (
              <div className="flex h-full items-center justify-center bg-slate-50 text-xs text-[#555d68]">
                Memuat titik videotron pada peta...
              </div>
            ) : (
              <NocIndonesiaMap
                sites={filteredMapSites}
                selectedSite={selectedSite}
                onSelectSite={(site) => {
                  setSelectedSite(site);
                  setError(null);
                }}
              />
            )}
          </div>

          {selectedSite ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-[#fff4ef] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#f25f22]" />
                <div>
                  <span className="font-bold text-[#141c27]">
                    {selectedSite.name}
                  </span>
                  <span className="ml-2 text-[#555d68]">
                    ({selectedSite.location})
                  </span>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                  selectedSite.status === "NORMAL"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {selectedSite.status}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#fafbfd] px-4 py-2.5 text-xs text-[#555d68]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#f25f22]" />
              <span>
                Belum ada titik dipilih — klik langsung salah satu marker pada
                peta di atas.
              </span>
            </div>
          )}
        </div>

        {/* Right 5 cols: NOC Ticket Creation Form */}
        <form
          onSubmit={handleSubmit}
          className={`${cardClass} flex flex-col justify-between space-y-4 lg:col-span-5`}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Ticket className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Detail Tiket &amp; Foto Bukti Wajib
              </h2>
            </div>

            <div className="rounded-xl bg-[#f8f9ff] p-3 text-xs ring-1 ring-slate-900/[0.05]">
              <p className="font-mono text-[10px] font-bold text-[#555d68] uppercase">
                Titik Videotron Terpilih
              </p>
              {selectedSite ? (
                <p className="mt-1 font-bold text-[#141c27]">
                  {selectedSite.name}{" "}
                  <span className="font-normal text-[#555d68]">
                    — {selectedSite.location}
                  </span>
                </p>
              ) : (
                <p className="mt-1 text-slate-400">
                  Klik titik pada peta di sebelah kiri...
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Judul Gangguan *
              </label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Modul kabinet kanan bawah blank"
                className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Deskripsi Masalah *
              </label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan kondisi modul, kelistrikan, atau indikasi kerusakan..."
                className="w-full rounded-xl bg-[#eff4ff] p-3 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            {canAssignPic && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  PIC Teknisi (Opsional)
                </label>
                <select
                  value={picId}
                  onChange={(e) => setPicId(e.target.value)}
                  className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
                >
                  <option value="">-- Tugaskan nanti --</option>
                  {pics.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {BRANCH_LABELS[p.branch ?? "BANDUNG"]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-red-700">
                <Camera className="h-3.5 w-3.5" />
                <span>Foto Bukti Kerusakan (.jpg/.png maks 5MB) *</span>
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png"
                onChange={(e) => handleSelectPhoto(e.target.files?.[0])}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#fff4ef] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#f25f22]"
              />
              {photoPreviewUrl && (
                <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1.5">
                  <img
                    src={photoPreviewUrl}
                    alt="Preview foto bukti kerusakan"
                    className="h-36 w-full rounded-lg object-cover"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <Link
              href={backHref}
              className="rounded-xl border border-[#e4e7ec] px-4 py-2 text-xs font-semibold text-[#555d68] hover:bg-slate-50"
            >
              Batal
            </Link>
            <VisitigaButton
              type="submit"
              size="sm"
              disabled={submitting || !selectedSite}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>{submitting ? "Membuat Tiket..." : "Buat Tiket NOC"}</span>
            </VisitigaButton>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function NewNocTicketPage() {
  return (
    <PortalShell
      title="Buat Tiket NOC"
      allowedRoles={["PIC"]}
    >
      <Suspense
        fallback={
          <div className="py-12 text-center text-xs text-[#555d68]">
            Memuat halaman pembuatan tiket...
          </div>
        }
      >
        <NewNocTicketContent />
      </Suspense>
    </PortalShell>
  );
}
