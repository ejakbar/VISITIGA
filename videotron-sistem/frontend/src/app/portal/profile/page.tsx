"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  AtSign,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { resolveBackendMediaUrl } from "@/lib/api";
import { getRoleDashboardPath, type UserRole } from "@/lib/auth";
import {
  changeOwnPassword,
  uploadOwnProfileAvatar,
} from "@/lib/portal-api";

const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Administrator",
  ADMIN: "Admin CMS & Servis",
  GUDANG: "Staff Gudang",
  PIC: "PIC NOC & Teknisi",
};

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

function ProfileSettingsContent() {
  const { user, updateUser, getBranchLabel } = usePortalContext();

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarFeedback, setAvatarFeedback] = useState<string | null>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPwFields, setShowPwFields] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwFeedback, setPwFeedback] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

  const handleSelectAvatarFile = (file: File | undefined) => {
    if (!file) return;
    setAvatarError(null);
    setAvatarFeedback(null);
    if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    setAvatarFile(file);
    setAvatarPreviewUrl(URL.createObjectURL(file));
  };

  const handleUploadAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avatarFile) {
      setAvatarError("Pilih berkas foto (.jpg/.jpeg/.png maks 5MB) terlebih dahulu.");
      return;
    }
    setSavingAvatar(true);
    setAvatarError(null);
    setAvatarFeedback(null);
    try {
      const res = await uploadOwnProfileAvatar(avatarFile);
      updateUser(res.user);
      setAvatarFile(null);
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
        setAvatarPreviewUrl(null);
      }
      setAvatarFeedback(res.message || "Foto profil berhasil diperbarui.");
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : "Gagal mengunggah foto profil.",
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwFeedback(null);
    if (newPw.trim().length < 6) {
      setPwError("Kata sandi baru minimal 6 karakter dan tidak boleh hanya spasi.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }
    setChangingPw(true);
    try {
      const res = await changeOwnPassword({
        currentPassword: currentPw,
        newPassword: newPw,
      });
      setPwFeedback(
        res.message || "Kata sandi berhasil diperbarui dan di-hash ulang.",
      );
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : "Gagal mengubah kata sandi.",
      );
    } finally {
      setChangingPw(false);
    }
  };

  const resolvedAvatar =
    avatarPreviewUrl ??
    (user.avatarUrl
      ? (resolveBackendMediaUrl(user.avatarUrl) ?? user.avatarUrl)
      : null);

  return (
    <div className="space-y-5">
      <div>
        <Link
          href={getRoleDashboardPath(user.role)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#555d68] hover:text-[#f25f22]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Dashboard</span>
        </Link>
        <h1 className="mt-1.5 text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
          Profil &amp; Pengaturan Akun
        </h1>
        <p className="mt-0.5 text-xs text-[#555d68]">
          Lihat informasi data diri akun Anda, perbarui foto profil, dan ubah kata
          sandi keamanan.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Column: Foto Profil */}
        <div className={`${cardClass} flex flex-col justify-between space-y-5 lg:col-span-5`}>
          <div>
            <div className="flex items-center gap-2">
              <Camera className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">Foto Profil</h2>
            </div>

            <form onSubmit={handleUploadAvatar} className="mt-5 space-y-4">
              {avatarError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {avatarError}
                </div>
              )}
              {avatarFeedback && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{avatarFeedback}</span>
                </div>
              )}

              <div className="flex flex-col items-center rounded-2xl bg-[#f8f9ff] p-6 text-center">
                {resolvedAvatar ? (
                  <img
                    src={resolvedAvatar}
                    alt={user.name}
                    className="h-28 w-28 rounded-full object-cover ring-4 ring-white shadow-md"
                  />
                ) : (
                  <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#141c27] text-3xl font-extrabold text-white ring-4 ring-white shadow-md">
                    {user.name.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <h3 className="mt-3 text-base font-extrabold text-[#141c27]">
                  {user.name}
                </h3>
                <p className="font-mono text-xs text-[#555d68]">
                  @{user.username}
                </p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#fff4ef] px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[#f25f22]">
                  {ROLE_LABELS[user.role]}
                </span>

                <label className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]">
                  <Camera className="h-3.5 w-3.5 text-[#f25f22]" />
                  <span>
                    {avatarFile ? avatarFile.name : "Pilih Foto Baru (.jpg / .png)"}
                  </span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleSelectAvatarFile(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
                <p className="mt-2 text-[11px] text-[#555d68]">
                  Format JPG, JPEG, atau PNG maksimal 5MB.
                </p>
              </div>

              <VisitigaButton
                type="submit"
                size="sm"
                disabled={savingAvatar || !avatarFile}
                className="w-full"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>
                  {savingAvatar ? "Mengunggah..." : "Simpan Foto Profil"}
                </span>
              </VisitigaButton>
            </form>
          </div>
        </div>

        {/* Right Column: Data Diri + Ubah Kata Sandi */}
        <div className="space-y-5 lg:col-span-7">
          <div className={`${cardClass} space-y-4`}>
            <div className="flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Informasi Data Diri
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#555d68]">
                  <UserIcon className="h-3 w-3 text-[#f25f22]" />
                  <span>NAMA LENGKAP</span>
                </p>
                <p className="mt-1 text-xs font-bold text-[#141c27]">
                  {user.name}
                </p>
              </div>

              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#555d68]">
                  <AtSign className="h-3 w-3 text-[#f25f22]" />
                  <span>USERNAME</span>
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-[#141c27]">
                  @{user.username}
                </p>
              </div>

              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#555d68]">
                  <Mail className="h-3 w-3 text-[#f25f22]" />
                  <span>EMAIL (2FA OTP)</span>
                </p>
                <p className="mt-1 break-all font-mono text-xs font-bold text-[#141c27]">
                  {user.email ?? "Belum diatur"}
                </p>
              </div>

              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#555d68]">
                  <MapPin className="h-3 w-3 text-[#f25f22]" />
                  <span>PENEMPATAN / CABANG</span>
                </p>
                <p className="mt-1 text-xs font-bold text-[#141c27]">
                  {getBranchLabel(user.branch ?? "BANDUNG")}
                </p>
              </div>

              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#555d68]">
                  <ShieldCheck className="h-3 w-3 text-[#f25f22]" />
                  <span>PERAN / HAK AKSES</span>
                </p>
                <p className="mt-1 text-xs font-bold text-[#141c27]">
                  {ROLE_LABELS[user.role]} ({user.role})
                </p>
              </div>

              <div className="rounded-xl bg-[#f8f9ff] p-3.5">
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  LOGIN TERAKHIR
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-[#141c27]">
                  {user.lastLoginAt
                    ? new Date(user.lastLoginAt).toLocaleString("id-ID")
                    : "Sesi aktif saat ini"}
                </p>
              </div>
            </div>
          </div>

          <form
            id="ubah-kata-sandi"
            onSubmit={handleChangeOwnPassword}
            className={`${cardClass} space-y-4`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#f25f22]" />
                <h2 className="text-sm font-bold text-[#141c27]">
                  Ubah Kata Sandi
                </h2>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                Auto-Hash bcrypt
              </span>
            </div>

            {pwError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {pwError}
              </div>
            )}
            {pwFeedback && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{pwFeedback}</span>
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Kata Sandi Saat Ini *
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required
                    type={showPwFields ? "text" : "password"}
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="Masukkan kata sandi saat ini"
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-9 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPwFields((v) => !v)}
                    className="absolute right-2.5 cursor-pointer p-1 text-slate-400 hover:text-[#141c27]"
                    aria-label={
                      showPwFields
                        ? "Sembunyikan kata sandi"
                        : "Lihat kata sandi"
                    }
                  >
                    {showPwFields ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Kata Sandi Baru * (min. 6 karakter)
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required
                    minLength={6}
                    type={showPwFields ? "text" : "password"}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                  Konfirmasi Kata Sandi Baru *
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required
                    minLength={6}
                    type={showPwFields ? "text" : "password"}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <VisitigaButton type="submit" size="sm" disabled={changingPw}>
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {changingPw ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
                </span>
              </VisitigaButton>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function PortalProfilePage() {
  return (
    <PortalShell
      title="Profil & Pengaturan Akun"
      allowedRoles={["SUPER_ADMIN", "ADMIN", "GUDANG", "PIC"]}
    >
      <ProfileSettingsContent />
    </PortalShell>
  );
}
