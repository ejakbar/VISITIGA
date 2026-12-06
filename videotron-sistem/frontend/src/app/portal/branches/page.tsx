"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crosshair,
  Globe,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Star,
  Ticket,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  createBranchOffice,
  deleteBranchOffice,
  fetchBranchesForManagement,
  updateBranchOffice,
  type BranchOfficeDto,
} from "@/lib/portal-api";

const NocLocationPickerMap = dynamic(
  () => import("@/components/portal/noc-location-picker-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-xl bg-slate-100 text-xs font-medium text-slate-500">
        Memuat peta lokasi cabang...
      </div>
    ),
  },
);

const DEFAULT_LAT = -6.9175;
const DEFAULT_LNG = 107.6191;

function deriveBranchCodePreview(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/^CABANG[\s_-]+/, "")
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

interface BranchFormState {
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  latitude: number;
  longitude: number;
  isHeadOffice: boolean;
  isActive: boolean;
}

const INITIAL_FORM: BranchFormState = {
  code: "",
  name: "",
  city: "",
  address: "",
  phone: "",
  latitude: DEFAULT_LAT,
  longitude: DEFAULT_LNG,
  isHeadOffice: false,
  isActive: true,
};

function BranchesManagementContent() {
  const { lastEvent, refreshBranches } = usePortalContext();

  const [branches, setBranches] = useState<BranchOfficeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchOfficeDto | null>(null);
  const [form, setForm] = useState<BranchFormState>(INITIAL_FORM);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [mapZoom, setMapZoom] = useState(11);
  const [mapQuery, setMapQuery] = useState("");
  const [searchingMap, setSearchingMap] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBranches = useCallback(async () => {
    try {
      const list = await fetchBranchesForManagement();
      setBranches(list);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat daftar lokasi kantor cabang.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchBranchesForManagement()
      .then((list) => {
        if (!active) return;
        setBranches(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar lokasi kantor cabang.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!lastEvent) return;
    if (
      !lastEvent.event.startsWith("data.changed:branch") &&
      lastEvent.event !== "socket.reconnected"
    ) {
      return;
    }
    let active = true;
    fetchBranchesForManagement()
      .then((list) => {
        if (active) setBranches(list);
      })
      .catch(() => {
        // Abaikan error sinkronisasi latar belakang
      });
    return () => {
      active = false;
    };
  }, [lastEvent]);

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (statusFilter === "ACTIVE" && !b.isActive) return false;
      if (statusFilter === "INACTIVE" && b.isActive) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.city ?? "").toLowerCase().includes(q) ||
        (b.address ?? "").toLowerCase().includes(q)
      );
    });
  }, [branches, search, statusFilter]);

  const stats = useMemo(() => {
    const total = branches.length;
    const active = branches.filter((b) => b.isActive).length;
    const totalUsers = branches.reduce((acc, b) => acc + (b.usage?.users ?? 0), 0);
    const headOffice = branches.find((b) => b.isHeadOffice);
    return { total, active, totalUsers, headOffice };
  }, [branches]);

  const openCreateModal = () => {
    setEditingBranch(null);
    setForm(INITIAL_FORM);
    setCodeManuallyEdited(false);
    setMapQuery("");
    setMapNotice(null);
    setMapZoom(11);
    setModalOpen(true);
  };

  const openEditModal = (branch: BranchOfficeDto) => {
    setEditingBranch(branch);
    setForm({
      code: branch.code,
      name: branch.name,
      city: branch.city ?? "",
      address: branch.address ?? "",
      phone: branch.phone ?? "",
      latitude: branch.latitude ?? DEFAULT_LAT,
      longitude: branch.longitude ?? DEFAULT_LNG,
      isHeadOffice: branch.isHeadOffice,
      isActive: branch.isActive,
    });
    setCodeManuallyEdited(true);
    setMapQuery(branch.city ?? branch.name);
    setMapNotice(null);
    setMapZoom(13);
    setModalOpen(true);
  };

  const handleSearchLocation = async () => {
    const q = mapQuery.trim() || form.city.trim() || form.address.trim() || form.name.trim();
    if (!q) {
      setMapNotice("Masukkan nama kota atau alamat untuk mencari koordinat peta.");
      return;
    }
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
      if (!data.length) {
        setMapNotice(`Lokasi "${q}" tidak ditemukan. Silakan klik langsung pada peta.`);
        return;
      }
      const picked = data[0];
      const lat = Number(Number(picked.lat).toFixed(6));
      const lng = Number(Number(picked.lon).toFixed(6));
      setForm((prev) => ({
        ...prev,
        latitude: lat,
        longitude: lng,
        address: prev.address.trim() ? prev.address : picked.display_name,
      }));
      setMapZoom(14);
      setMapNotice(`Titik peta diarahkan ke: ${picked.display_name}`);
    } catch {
      setMapNotice("Gagal menghubungi layanan pencarian peta. Silakan klik langsung pada peta.");
    } finally {
      setSearchingMap(false);
    }
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMapNotice("Browser ini tidak mendukung deteksi GPS.");
      return;
    }
    setLocatingGps(true);
    setMapNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
        setMapZoom(15);
        setMapNotice("Koordinat GPS perangkat berhasil diambil.");
        setLocatingGps(false);
      },
      () => {
        setMapNotice("Izin lokasi ditolak atau GPS tidak tersedia.");
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Nama kantor cabang wajib diisi.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      if (editingBranch) {
        await updateBranchOffice(editingBranch.id, {
          name: form.name.trim(),
          city: form.city.trim(),
          address: form.address.trim(),
          phone: form.phone.trim(),
          latitude: form.latitude,
          longitude: form.longitude,
          isHeadOffice: form.isHeadOffice,
          isActive: form.isActive,
        });
        setFeedback(`Lokasi cabang "${form.name.trim()}" berhasil diperbarui.`);
      } else {
        const derivedCode = deriveBranchCodePreview(
          form.code.trim() || form.city.trim() || form.name.trim(),
        );
        const created = await createBranchOffice({
          code: derivedCode || undefined,
          name: form.name.trim(),
          city: form.city.trim() || undefined,
          address: form.address.trim() || undefined,
          phone: form.phone.trim() || undefined,
          latitude: form.latitude,
          longitude: form.longitude,
          isHeadOffice: form.isHeadOffice,
          isActive: form.isActive,
        });
        setFeedback(
          `Kantor cabang baru "${created.name}" (${created.code}) berhasil ditambahkan dan siap dipilih di seluruh sistem.`,
        );
      }

      setModalOpen(false);
      await Promise.all([loadBranches(), refreshBranches()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan data lokasi kantor cabang.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (branch: BranchOfficeDto) => {
    setBusyId(branch.id);
    setError(null);
    setFeedback(null);
    try {
      await updateBranchOffice(branch.id, { isActive: !branch.isActive });
      setFeedback(
        !branch.isActive
          ? `Cabang "${branch.name}" diaktifkan kembali.`
          : `Cabang "${branch.name}" dinonaktifkan dari pilihan dropdown baru.`,
      );
      await Promise.all([loadBranches(), refreshBranches()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengubah status cabang.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBranch = async (branch: BranchOfficeDto) => {
    if (
      !window.confirm(
        `Hapus lokasi kantor cabang "${branch.name}" (${branch.code})? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      return;
    }

    setBusyId(branch.id);
    setError(null);
    setFeedback(null);
    try {
      await deleteBranchOffice(branch.id);
      setFeedback(`Kantor cabang "${branch.name}" berhasil dihapus.`);
      await Promise.all([loadBranches(), refreshBranches()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus kantor cabang.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-bold text-[#141c27]">
            Lokasi Kantor Cabang
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Tambah, perbarui koordinat, atau kelola kantor cabang baru yang langsung
            sinkron ke penempatan staf, gudang, dan tiket lapangan.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <VisitigaButton type="button" size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Cabang</span>
          </VisitigaButton>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#555d68]">
            <span>Total Kantor Cabang</span>
            <Building2 className="h-4 w-4 text-[#f25f22]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#141c27]">
            {stats.total}
          </p>
          <p className="mt-0.5 text-[11px] text-[#555d68]">
            {stats.active} cabang beroperasi aktif
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#555d68]">
            <span>Kantor Pusat</span>
            <Star className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 truncate font-display text-base font-bold text-[#141c27]">
            {stats.headOffice?.city || stats.headOffice?.name || "-"}
          </p>
          <p className="mt-1 text-[11px] text-[#555d68]">
            Kode: {stats.headOffice?.code ?? "-"}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#555d68]">
            <span>Total Akun Ditempatkan</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#141c27]">
            {stats.totalUsers}
          </p>
          <p className="mt-0.5 text-[11px] text-[#555d68]">
            Tersebar di {stats.active} cabang
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#555d68]">
            <span>Status Sinkronisasi</span>
            <Globe className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-base font-bold text-emerald-700">
            Dinamis & Real-Time
          </p>
          <p className="mt-1 text-[11px] text-[#555d68]">
            Otomatis tersedia di seluruh form
          </p>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama cabang, kode, kota, atau alamat..."
            className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] placeholder:text-[#555d68]/65 focus:border-[#f25f22] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 p-1">
          {(
            [
              { value: "ALL", label: `Semua (${branches.length})` },
              {
                value: "ACTIVE",
                label: `Aktif (${branches.filter((b) => b.isActive).length})`,
              },
              {
                value: "INACTIVE",
                label: `Nonaktif (${branches.filter((b) => !b.isActive).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`rounded-md px-3 py-1.5 text-[11px] font-medium transition ${
                statusFilter === tab.value
                  ? "bg-white text-[#141c27] shadow-xs"
                  : "text-[#555d68] hover:text-[#141c27]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Branch Cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06]"
            />
          ))}
        </div>
      ) : filteredBranches.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#e4e7ec] bg-white px-6 py-12 text-center">
          <Building2 className="h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-[#141c27]">
            Belum ada lokasi kantor cabang yang cocok
          </p>
          <p className="mt-1 text-xs text-[#555d68]">
            Ubah kata kunci pencarian atau klik &quot;Tambah Cabang&quot; untuk menambahkan
            lokasi baru.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredBranches.map((branch) => {
            const totalUsage =
              (branch.usage?.users ?? 0) +
              (branch.usage?.inventoryItems ?? 0) +
              (branch.usage?.tickets ?? 0);
            const isBusy = busyId === branch.id;

            return (
              <div
                key={branch.id}
                className={`flex flex-col justify-between rounded-2xl bg-white p-5 ring-1 transition shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)] ${
                  branch.isActive
                    ? "ring-slate-900/[0.06]"
                    : "opacity-75 ring-slate-200 bg-slate-50/60"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-[#141c27]">
                          {branch.name}
                        </h3>
                        {branch.isHeadOffice && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-600" />
                            Pusat
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            branch.isActive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {branch.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] font-semibold text-[#f25f22]">
                        Kode: {branch.code}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(branch)}
                        disabled={isBusy}
                        title="Edit lokasi kantor cabang"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e4e7ec] bg-white text-[#555d68] transition hover:border-[#f25f22]/40 hover:text-[#f25f22] disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {!branch.isHeadOffice && totalUsage === 0 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteBranch(branch)}
                          disabled={isBusy}
                          title="Hapus cabang"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-[#555d68]">
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {branch.city ? `${branch.city} — ` : ""}
                        {branch.address || "Alamat lengkap belum diisi"}
                      </span>
                    </div>
                    {branch.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{branch.phone}</span>
                      </div>
                    )}
                    {branch.latitude !== null && branch.longitude !== null && (
                      <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
                        <Crosshair className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>
                          {branch.latitude.toFixed(5)}, {branch.longitude.toFixed(5)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#555d68]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-blue-600" />
                      <strong className="text-[#141c27]">{branch.usage?.users ?? 0}</strong> Staf
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Package className="h-3.5 w-3.5 text-amber-600" />
                      <strong className="text-[#141c27]">
                        {branch.usage?.inventoryItems ?? 0}
                      </strong>{" "}
                      SKU Gudang
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Ticket className="h-3.5 w-3.5 text-emerald-600" />
                      <strong className="text-[#141c27]">{branch.usage?.tickets ?? 0}</strong>{" "}
                      Tiket
                    </span>
                  </div>

                  {!branch.isHeadOffice && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(branch)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                        branch.isActive
                          ? "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      {branch.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Kantor Cabang */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#141c27]">
                  {editingBranch
                    ? `Edit Kantor Cabang: ${editingBranch.name}`
                    : "Tambah Lokasi Kantor Cabang Baru"}
                </h2>
                <p className="mt-0.5 text-xs text-[#555d68]">
                  Isi detail kantor cabang dan tentukan titik lokasinya pada peta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-[#141c27]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#141c27]">
                    Nama Kantor Cabang *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        name: nextName,
                        code:
                          !editingBranch && !codeManuallyEdited && !prev.city.trim()
                            ? deriveBranchCodePreview(nextName)
                            : prev.code,
                      }));
                    }}
                    placeholder="Contoh: Cabang Semarang"
                    className="h-10 w-full rounded-lg border border-[#e4e7ec] px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#141c27]">
                    Kode Cabang {editingBranch ? "(Terkunci)" : "(Otomatis / Kustom)"}
                  </label>
                  <input
                    type="text"
                    value={form.code}
                    disabled={Boolean(editingBranch)}
                    onChange={(e) => {
                      setCodeManuallyEdited(true);
                      setForm((prev) => ({
                        ...prev,
                        code: deriveBranchCodePreview(e.target.value),
                      }));
                    }}
                    placeholder="Contoh: SEMARANG"
                    className="h-10 w-full rounded-lg border border-[#e4e7ec] px-3 font-mono text-xs text-[#141c27] uppercase focus:border-[#f25f22] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  <p className="mt-1 text-[10px] text-[#555d68]">
                    Digunakan sebagai identitas unik cabang untuk staf, stok gudang, dan tiket.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#141c27]">
                    Kota / Kabupaten
                  </label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => {
                      const nextCity = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        city: nextCity,
                        code:
                          !editingBranch && !codeManuallyEdited
                            ? deriveBranchCodePreview(nextCity || prev.name)
                            : prev.code,
                      }));
                    }}
                    placeholder="Contoh: Semarang"
                    className="h-10 w-full rounded-lg border border-[#e4e7ec] px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#141c27]">
                    Nomor Telepon Kantor
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="Contoh: 024-8410123"
                    className="h-10 w-full rounded-lg border border-[#e4e7ec] px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#141c27]">
                  Alamat Lengkap Kantor Cabang
                </label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                  placeholder="Jl. Pandanaran No. 45, Kota Semarang, Jawa Tengah"
                  className="w-full rounded-lg border border-[#e4e7ec] p-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                />
              </div>

              {/* Interactive Map Location Picker */}
              <div className="rounded-xl border border-[#e4e7ec] bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#141c27]">
                      Titik Koordinat Kantor di Peta
                    </p>
                    <p className="text-[11px] text-[#555d68]">
                      Cari kota, klik lokasi pada peta, atau geser pin oranye.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseGps}
                    disabled={locatingGps}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e4e7ec] bg-white px-2.5 text-[11px] font-medium text-[#141c27] transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-[#f25f22]" />
                    <span>{locatingGps ? "Mencari GPS..." : "Gunakan GPS"}</span>
                  </button>
                </div>

                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={mapQuery}
                    onChange={(e) => setMapQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearchLocation();
                      }
                    }}
                    placeholder="Cari alamat atau kota (mis: Semarang, Medan, Makassar)..."
                    className="h-9 flex-1 rounded-lg border border-[#e4e7ec] bg-white px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearchLocation()}
                    disabled={searchingMap}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#141c27] px-3 text-xs font-medium text-white transition hover:bg-[#1e293b] disabled:opacity-50"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>{searchingMap ? "Mencari..." : "Cari"}</span>
                  </button>
                </div>

                {mapNotice && (
                  <p className="mt-2 text-[11px] font-medium text-[#555d68]">{mapNotice}</p>
                )}

                <div className="mt-2.5 h-[260px] w-full overflow-hidden rounded-xl border border-[#e4e7ec]">
                  <NocLocationPickerMap
                    latitude={form.latitude}
                    longitude={form.longitude}
                    zoom={mapZoom}
                    onChange={(lat, lng) =>
                      setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))
                    }
                  />
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#555d68]">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={form.latitude}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          setForm((prev) => ({ ...prev, latitude: val }));
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-[#e4e7ec] bg-white px-3 font-mono text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#555d68]">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={form.longitude}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          setForm((prev) => ({ ...prev, longitude: val }));
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-[#e4e7ec] bg-white px-3 font-mono text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 rounded-xl border border-[#e4e7ec] px-4 py-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#141c27]">
                  <input
                    type="checkbox"
                    checked={form.isHeadOffice}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isHeadOffice: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#f25f22] focus:ring-[#f25f22]"
                  />
                  <span>Tetapkan sebagai Kantor Pusat</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#141c27]">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isActive: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#f25f22] focus:ring-[#f25f22]"
                  />
                  <span>Status Cabang Aktif</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex h-9 items-center rounded-lg border border-[#e4e7ec] px-4 text-xs font-medium text-[#555d68] hover:bg-slate-50"
                >
                  Batal
                </button>
                <VisitigaButton type="submit" size="sm" disabled={submitting}>
                  {submitting
                    ? "Menyimpan..."
                    : editingBranch
                      ? "Simpan Perubahan"
                      : "Tambah Kantor Cabang"}
                </VisitigaButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PortalBranchesPage() {
  return (
    <PortalShell title="Kantor Cabang" allowedRoles={["SUPER_ADMIN"]}>
      <BranchesManagementContent />
    </PortalShell>
  );
}
