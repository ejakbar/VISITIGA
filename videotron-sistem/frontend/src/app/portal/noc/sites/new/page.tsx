"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  Compass,
  MapPin,
  Monitor,
  Save,
  Search,
  Video,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { createNocSite } from "@/lib/portal-api";

const NocLocationPickerMap = dynamic(
  () => import("@/components/portal/noc-location-picker-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-xl bg-slate-100 text-xs font-medium text-slate-500">
        Memuat Peta Interaktif...
      </div>
    ),
  },
);

const BRANCH_PRESETS: Array<{
  label: string;
  cityLabel: string;
  lat: number;
  lng: number;
}> = [
  {
    label: "Bandung (Pusat)",
    cityLabel: "Bandung, Jawa Barat",
    lat: -6.914744,
    lng: 107.60981,
  },
  {
    label: "Jakarta",
    cityLabel: "Jakarta Pusat, DKI Jakarta",
    lat: -6.194957,
    lng: 106.823069,
  },
  {
    label: "Yogyakarta",
    cityLabel: "Yogyakarta, DIY",
    lat: -7.79558,
    lng: 110.36949,
  },
  {
    label: "Surabaya",
    cityLabel: "Surabaya, Jawa Timur",
    lat: -7.257472,
    lng: 112.75209,
  },
];

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

function NewNocSiteContent() {
  const router = useRouter();
  const { user, branches, getBranchLabel } = usePortalContext();

  const branchPresets =
    branches.filter(
      (b) => typeof b.latitude === "number" && typeof b.longitude === "number",
    ).length > 0
      ? branches
          .filter(
            (b): b is typeof b & { latitude: number; longitude: number } =>
              typeof b.latitude === "number" && typeof b.longitude === "number",
          )
          .map((b) => ({
            label: getBranchLabel(b.code),
            cityLabel: b.city || b.address || getBranchLabel(b.code),
            lat: b.latitude,
            lng: b.longitude,
          }))
      : BRANCH_PRESETS;

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [latitude, setLatitude] = useState(-6.914744);
  const [longitude, setLongitude] = useState(107.60981);
  const [mapZoom, setMapZoom] = useState(13);
  const [cctvUrl, setCctvUrl] = useState("");
  const [rustdeskId, setRustdeskId] = useState("");
  const [rustdeskPassword, setRustdeskPassword] = useState("");

  const [mapSearchQuery, setMapSearchQuery] = useState("");
  const [searchingMap, setSearchingMap] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapNotice, setMapNotice] = useState<string | null>(null);

  const handleMapPick = (lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
    setMapNotice(null);
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMapNotice("Browser atau perangkat ini tidak mendukung deteksi GPS.");
      return;
    }
    setLocatingGps(true);
    setMapNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        setMapZoom(16);
        setMapNotice("Pin peta diarahkan ke lokasi GPS perangkat Anda saat ini.");
        setLocatingGps(false);
      },
      () => {
        setMapNotice(
          "Gagal mengambil lokasi GPS. Pastikan izin lokasi di browser aktif atau klik langsung titik pada peta.",
        );
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = mapSearchQuery.trim();
    if (!q) return;
    setSearchingMap(true);
    setMapNotice(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&q=${encodeURIComponent(q)}`,
      );
      const data = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (!data || data.length === 0) {
        setMapNotice(
          "Alamat/lokasi tidak ditemukan di pencarian. Klik langsung titiknya pada peta.",
        );
        return;
      }
      const top = data[0];
      const lat = Number(Number(top.lat).toFixed(6));
      const lng = Number(Number(top.lon).toFixed(6));
      setLatitude(lat);
      setLongitude(lng);
      setMapZoom(15);
      if (!location.trim()) {
        setLocation(top.display_name.split(",").slice(0, 3).join(", ").trim());
      }
      setMapNotice(`Lokasi ditemukan: ${top.display_name}`);
    } catch {
      setMapNotice(
        "Gagal menghubungi pencarian peta. Silakan geser atau klik langsung titiknya pada peta.",
      );
    } finally {
      setSearchingMap(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await createNocSite({
        name: name.trim(),
        location: location.trim(),
        latitude,
        longitude,
        cctvUrl: cctvUrl.trim() || undefined,
        rustdeskId: rustdeskId.replace(/\s+/g, "").trim() || undefined,
        rustdeskPassword: rustdeskPassword.trim() || undefined,
      });
      router.push(`/portal/noc/${created.id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan titik lokasi CCTV baru.",
      );
      setSaving(false);
    }
  };

  const backHref = user.role === "PIC" ? "/portal/pic" : "/portal/noc/sites";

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
            Tambah Titik Videotron &amp; CCTV
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Klik langsung lokasi pemasangan pada peta atau gunakan GPS saat di
            lapangan, lalu isi detail site dan path CCTV.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left 7 cols: Interactive Map Picker */}
        <div className={`${cardClass} flex flex-col space-y-3 lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Pilih Titik Lokasi di Peta
              </h2>
            </div>
            <button
              type="button"
              onClick={handleUseGps}
              disabled={locatingGps}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#fff4ef] px-3 py-1.5 text-xs font-semibold text-[#f25f22] transition-colors hover:bg-[#ffe5d8] disabled:opacity-50"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>
                {locatingGps ? "Mendeteksi GPS..." : "Gunakan Lokasi GPS Saya"}
              </span>
            </button>
          </div>

          <form onSubmit={handleSearchPlace} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={mapSearchQuery}
                onChange={(e) => setMapSearchQuery(e.target.value)}
                placeholder="Cari nama jalan, gedung, atau kota (mis. Bundaran HI Jakarta)..."
                className="h-9 w-full rounded-xl bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchingMap}
              className="cursor-pointer rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:opacity-50"
            >
              {searchingMap ? "Mencari..." : "Cari Peta"}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#555d68]">
              Cabang cepat:
            </span>
            {branchPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setLatitude(preset.lat);
                  setLongitude(preset.lng);
                  setMapZoom(13);
                  if (!location.trim()) setLocation(preset.cityLabel);
                  setMapNotice(null);
                }}
                className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-[#fafbfd] px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="h-[400px] w-full overflow-hidden rounded-xl border border-[#e4e7ec]">
            <NocLocationPickerMap
              latitude={latitude}
              longitude={longitude}
              zoom={mapZoom}
              onChange={handleMapPick}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f8f9ff] px-3.5 py-2 text-[11px] text-[#555d68]">
            <span>
              Klik atau geser pin oranye di peta untuk menentukan titik lokasi
              yang tepat.
            </span>
            <span className="font-mono font-bold text-[#141c27]">
              Pin: {latitude.toFixed(6)}, {longitude.toFixed(6)}
            </span>
          </div>

          {mapNotice && (
            <p className="text-[11px] font-medium text-[#f25f22]">
              {mapNotice}
            </p>
          )}
        </div>

        {/* Right 5 cols: Site & CCTV Form */}
        <form
          onSubmit={handleSubmit}
          className={`${cardClass} flex flex-col justify-between space-y-4 lg:col-span-5`}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Video className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Detail Titik &amp; Stream CCTV
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Nama Site / Titik *
              </label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: JKT-01 Bundaran HI"
                className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Alamat / Kota Pemasangan *
              </label>
              <textarea
                required
                rows={2}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Contoh: Jl. MH Thamrin No. 1, Jakarta Pusat"
                className="w-full rounded-xl bg-[#eff4ff] p-3 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                Path / URL CCTV (MediaMTX / RTSP)
              </label>
                <input
                  type="text"
                  value={cctvUrl}
                  onChange={(e) => setCctvUrl(e.target.value)}
                  placeholder="Contoh: nvr-01 atau https://xxxx.trycloudflare.com/nvr-01/index.m3u8"
                  className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-[#555d68]">
                  Isi URL tunnel HTTPS MediaMTX (mis.{" "}
                  <span className="font-mono">https://xxxx.trycloudflare.com/nvr-01/index.m3u8</span>)
                  atau slug path MediaMTX (<span className="font-mono">nvr-01</span>).
                </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#141c27]">
                  <Monitor className="h-3.5 w-3.5 text-[#555d68]" />
                  <span>RustDesk ID (Opsional)</span>
                </label>
                <input
                  type="text"
                  value={rustdeskId}
                  onChange={(e) => setRustdeskId(e.target.value)}
                  placeholder="Contoh: 123 456 789"
                  className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#141c27]">
                  <span>Password Aplikasi RustDesk (Tanpa ACC)</span>
                </label>
                <input
                  type="password"
                  value={rustdeskPassword}
                  onChange={(e) => setRustdeskPassword(e.target.value)}
                  placeholder="Password permanen aplikasi RustDesk"
                  className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <Link
              href={backHref}
              className="rounded-xl border border-[#e4e7ec] px-4 py-2 text-xs font-semibold text-[#555d68] hover:bg-slate-50"
            >
              Batal
            </Link>
            <VisitigaButton type="submit" size="sm" disabled={saving}>
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Menyimpan..." : "Simpan Titik & CCTV"}</span>
            </VisitigaButton>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function NewNocSitePage() {
  return (
    <PortalShell
      title="Tambah Titik Videotron & CCTV"
      allowedRoles={["PIC", "SUPER_ADMIN"]}
    >
      <NewNocSiteContent />
    </PortalShell>
  );
}
