"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  User,
  UserPlus,
  Warehouse,
} from "lucide-react";
import { usePortalContext } from "@/components/portal/portal-shell";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { type Branch, type UserRole } from "@/lib/auth";
import {
  createPortalUser,
  fetchPortalUserById,
  unlockPortalUser,
  updatePortalUser,
  type PortalUserDto,
} from "@/lib/portal-api";

export const ROLE_BADGE_MAP: Record<
  UserRole,
  {
    label: string;
    desc: string;
    badgeClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  SUPER_ADMIN: {
    label: "SUPER_ADMIN",
    desc: "Akses penuh seluruh modul & manajemen pengguna",
    badgeClass: "bg-slate-900 text-white",
    icon: ShieldCheck,
  },
  ADMIN: {
    label: "ADMIN",
    desc: "Mengelola Company Profile CMS & Layanan Servis",
    badgeClass: "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70",
    icon: Globe,
  },
  GUDANG: {
    label: "GUDANG",
    desc: "Mengelola master SKU, mutasi stok, opname & laporan",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
    icon: Warehouse,
  },
  PIC: {
    label: "PIC",
    desc: "Pemantauan NOC, CCTV, RustDesk & tiket lapangan",
    badgeClass: "bg-[#fff4ef] text-[#f25f22] ring-1 ring-orange-200/70",
    icon: Monitor,
  },
};

export function UserFormView({ userId }: { userId?: string }) {
  const router = useRouter();
  const isEdit = Boolean(userId);
  const { branchOptions, getBranchLabel } = usePortalContext();

  const [loading, setLoading] = useState(isEdit);
  const [loadedUser, setLoadedUser] = useState<PortalUserDto | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("PIC");
  const [branch, setBranch] = useState<Branch>("BANDUNG");

  const [submitting, setSubmitting] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadTargetUser = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const target = await fetchPortalUserById(userId);
      setLoadedUser(target);
      setName(target.name);
      setUsername(target.username);
      setEmail(target.email ?? "");
      setRole(target.role);
      setBranch(target.branch ?? "BANDUNG");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat detail akun pengguna.",
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadTargetUser();
  }, [loadTargetUser]);

  const handleUnlock = async () => {
    if (!loadedUser) return;
    setUnlocking(true);
    setError(null);
    try {
      const unlocked = await unlockPortalUser(loadedUser.id);
      setLoadedUser(unlocked);
      setFeedback(
        `Kunci keamanan akun @${unlocked.username} berhasil dibuka.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuka kunci.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      if (isEdit && userId) {
        await updatePortalUser(userId, {
          name: name.trim(),
          email: email.trim() || undefined,
          role,
          branch,
          ...(password.trim() ? { password } : {}),
        });
        router.push(
          `/portal/users?notice=${encodeURIComponent(
            `Akun @${username} berhasil diperbarui.`,
          )}`,
        );
      } else {
        await createPortalUser({
          name: name.trim(),
          username: username.trim(),
          email: email.trim() || undefined,
          password,
          role,
          branch,
        });
        router.push(
          `/portal/users?notice=${encodeURIComponent(
            `Akun staf @${username.trim()} berhasil dibuat.`,
          )}`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan data akun.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isLocked =
    loadedUser?.lockedUntil && new Date(loadedUser.lockedUntil) > new Date();

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-10 text-center text-xs font-semibold text-[#555d68] ring-1 ring-slate-900/[0.06]">
        Memuat detail akun staf...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Back Navigation */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/portal/users"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#555d68] hover:text-[#f25f22]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Daftar Pengguna &amp; Role</span>
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
              {isEdit
                ? `Edit Akun @${loadedUser?.username ?? username}`
                : "Tambah Akun Staf Internal"}
            </h1>
            {isEdit && loadedUser && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                  isLocked
                    ? "bg-red-100 text-red-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {isLocked ? (
                  <>
                    <ShieldAlert className="h-3 w-3" />
                    TERKUNCI ({loadedUser.failedLoginAttempts}x)
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    AKTIF
                  </>
                )}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#555d68]">
            {isEdit
              ? "Perbarui identitas, alamat email 2FA OTP, role akses, penempatan cabang, atau kata sandi staf."
              : "Buat akun staf baru beserta hak akses modul dan cabang penempatan. Seluruh akun wajib 2FA Email OTP."}
          </p>
        </div>

        {isEdit && isLocked && (
          <button
            type="button"
            disabled={unlocking}
            onClick={() => void handleUnlock()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-60"
          >
            <Unlock className="h-3.5 w-3.5" />
            <span>{unlocking ? "Membuka kunci..." : "Buka Kunci Akun"}</span>
          </button>
        )}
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

      <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12">
        {/* Left Main Form (8 cols) */}
        <div className="space-y-5 lg:col-span-8">
          {/* Card 1: Identitas & Email OTP */}
          <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
                <UserPlus className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#141c27]">
                  Informasi Identitas &amp; 2FA Email
                </h2>
                <p className="text-[11px] text-[#555d68]">
                  Alamat email digunakan sebagai tujuan kode OTP saat login.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Nama Lengkap *
                </label>
                <div className="relative flex items-center">
                  <User className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="h-10 w-full rounded-xl border border-transparent bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Username *
                </label>
                <div className="relative flex items-center">
                  <AtSign className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required
                    disabled={isEdit}
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: budi.noc"
                    className="h-10 w-full rounded-xl border border-transparent bg-[#eff4ff] pr-3 pl-9 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>
                {isEdit && (
                  <p className="mt-1 text-[10.5px] text-[#555d68]">
                    Username bersifat permanen dan tidak diubah.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Email (Penerima 2FA OTP) *
                </label>
                <div className="relative flex items-center">
                  <Mail className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required={!isEdit}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@gmail.com"
                    className="h-10 w-full rounded-xl border border-transparent bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Role & Cabang */}
          <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)] space-y-5">
            <div>
              <label className="mb-2 block text-xs font-bold text-[#141c27]">
                Peran / Hak Akses (Role) *
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["SUPER_ADMIN", "ADMIN", "GUDANG", "PIC"] as const).map(
                  (r) => {
                    const info = ROLE_BADGE_MAP[r];
                    const RIcon = info.icon;
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                          active
                            ? "border-[#f25f22] bg-[#fff4ef]/70 shadow-xs"
                            : "border-[#e4e7ec] bg-white hover:bg-[#f8f9ff]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                            active
                              ? "bg-[#f25f22] text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <RIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`font-mono text-xs font-bold ${
                              active ? "text-[#f25f22]" : "text-[#141c27]"
                            }`}
                          >
                            {info.label}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#555d68]">
                            {info.desc}
                          </p>
                        </div>
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <label className="mb-2 block text-xs font-bold text-[#141c27]">
                Penempatan Cabang *
              </label>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {branchOptions.map((b) => {
                  const active = branch === b.value;
                  return (
                    <button
                      key={b.value}
                      type="button"
                      onClick={() => setBranch(b.value)}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                        active
                          ? "border-[#f25f22] bg-[#fff4ef]/70 text-[#f25f22]"
                          : "border-[#e4e7ec] bg-white text-[#141c27] hover:bg-[#f8f9ff]"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{b.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (4 cols): Keamanan, Ringkasan, Submit */}
        <div className="space-y-5 lg:col-span-4">
          <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)] space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
                <KeyRound className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#141c27]">
                  Keamanan Kata Sandi
                </h2>
                <p className="text-[11px] text-[#555d68]">
                  Otomatis di-hash ulang dengan bcrypt.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                {isEdit
                  ? "Password Baru (opsional)"
                  : "Password Awal * (min. 6 karakter)"}
              </label>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  required={!isEdit}
                  type={showPassword ? "text" : "password"}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isEdit
                      ? "Kosongkan jika tidak mengubah"
                      : "Minimal 6 karakter"
                  }
                  className="h-10 w-full rounded-xl border border-transparent bg-[#eff4ff] pr-9 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 cursor-pointer p-1 text-slate-400 hover:text-[#141c27]"
                  aria-label={
                    showPassword ? "Sembunyikan password" : "Lihat password"
                  }
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {isEdit && loadedUser && (
            <div className="rounded-2xl bg-[#fafbfd] p-5 ring-1 ring-slate-900/[0.06] space-y-2.5 text-xs">
              <p className="text-[10.5px] font-bold tracking-wider uppercase text-[#555d68]">
                Ringkasan Akun Saat Ini
              </p>
              <div className="flex items-center justify-between">
                <span className="text-[#555d68]">Role Aktif</span>
                <span className="font-mono font-bold text-[#141c27]">
                  {loadedUser.role}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#555d68]">Cabang</span>
                <span className="font-semibold text-[#141c27]">
                  {getBranchLabel(loadedUser.branch ?? "BANDUNG")}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#555d68]">Login Terakhir</span>
                <span className="font-mono text-[11px] text-[#141c27]">
                  {loadedUser.lastLoginAt
                    ? new Date(loadedUser.lastLoginAt).toLocaleString("id-ID")
                    : "Belum pernah"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#555d68]">2FA Email OTP</span>
                <span className="font-bold text-emerald-700">Wajib Aktif</span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5 rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
            <VisitigaButton
              type="submit"
              size="md"
              disabled={submitting}
              className="w-full justify-center"
            >
              {submitting
                ? "Menyimpan..."
                : isEdit
                  ? "Simpan Perubahan Akun"
                  : "Buat Akun Staf"}
            </VisitigaButton>
            <Link
              href="/portal/users"
              className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-[#e4e7ec] bg-white px-4 text-xs font-semibold text-[#555d68] transition-colors hover:bg-slate-50"
            >
              Batal
            </Link>
          </div>
        </div>
      </form>
    </div>
  );
}
