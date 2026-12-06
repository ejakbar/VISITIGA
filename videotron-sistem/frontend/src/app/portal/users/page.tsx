"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  MapPin,
  Monitor,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { ROLE_BADGE_MAP } from "@/components/portal/user-form-view";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { KebabMenu } from "@/components/ui/kebab-menu";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { type Branch, type UserRole } from "@/lib/auth";
import {
  changePortalUserPassword,
  deletePortalUser,
  fetchPortalUsers,
  unlockPortalUser,
  type PortalUserDto,
} from "@/lib/portal-api";

const PAGE_SIZE = 10;

function UsersManagementContent() {
  const router = useRouter();
  const { lastEvent, branchOptions, getBranchLabel } = usePortalContext();
  const [users, setUsers] = useState<PortalUserDto[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "ALL">("ALL");
  const [branchFilter, setBranchFilter] = useState<Branch | "ALL">("ALL");
  const [page, setPage] = useState(1);

  const [passwordTarget, setPasswordTarget] = useState<PortalUserDto | null>(null);
  const [newUserPassword, setNewUserPassword] = useState("");
  const [confirmUserPassword, setConfirmUserPassword] = useState("");
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PortalUserDto | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      const list = await fetchPortalUsers();
      setUsers(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat daftar pengguna.",
      );
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const notice = new URLSearchParams(window.location.search).get("notice");
    if (notice) {
      setFeedback(notice);
      window.history.replaceState({}, "", "/portal/users");
    }
  }, []);

  useEffect(() => {
    if (lastEvent) {
      void loadUsers();
    }
  }, [lastEvent, loadUsers]);

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter, branchFilter]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (branchFilter !== "ALL" && (u.branch ?? "BANDUNG") !== branchFilter)
        return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, branchFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx =
    filteredUsers.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(filteredUsers.length, safePage * PAGE_SIZE);
  const pagedUsers = filteredUsers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const openPasswordModal = (u: PortalUserDto) => {
    setPasswordTarget(u);
    setNewUserPassword("");
    setConfirmUserPassword("");
    setShowNewUserPassword(false);
    setPasswordModalError(null);
  };

  const handleSubmitPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    setPasswordModalError(null);
    if (newUserPassword.trim().length < 6) {
      setPasswordModalError(
        "Password baru minimal 6 karakter dan tidak boleh hanya spasi.",
      );
      return;
    }
    if (newUserPassword !== confirmUserPassword) {
      setPasswordModalError("Konfirmasi password baru tidak cocok.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await changePortalUserPassword(
        passwordTarget.id,
        newUserPassword,
      );
      setFeedback(
        res.message ||
          `Password akun @${passwordTarget.username} berhasil diubah dan di-hash ulang.`,
      );
      setPasswordTarget(null);
      await loadUsers();
    } catch (err) {
      setPasswordModalError(
        err instanceof Error ? err.message : "Gagal mengubah password akun.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlock = async (user: PortalUserDto) => {
    setError(null);
    try {
      await unlockPortalUser(user.id);
      setFeedback(`Kunci keamanan akun @${user.username} berhasil dibuka.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuka kunci.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await deletePortalUser(deleteTarget.id);
      setFeedback(`Akun @${deleteTarget.username} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus akun.");
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Manajemen Akun & Peran Staf
          </h1>
          <p className="mt-0.5 text-xs text-[#555d68]">
            Kelola akun SUPER_ADMIN, ADMIN, GUDANG, dan PIC serta buka blokir
            akun yang terkena progressive lockout.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <VisitigaButton asChild size="sm">
            <Link href="/portal/users/new">
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Staf</span>
            </Link>
          </VisitigaButton>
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

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, username, atau email staf..."
            className="h-9 w-full rounded-lg bg-[#eff4ff] pr-3 pl-8 text-xs text-[#141c27] placeholder:text-[#555d68]/65 focus:border-[#f25f22] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown
            size="md"
            icon={MapPin}
            ariaLabel="Filter cabang penempatan"
            value={branchFilter}
            onChange={setBranchFilter}
            options={[
              { value: "ALL", label: "Semua Cabang", icon: MapPin },
              ...branchOptions.map((b) => ({
                value: b.value,
                label: b.label,
                icon: MapPin,
              })),
            ]}
          />
          <FilterDropdown
            size="md"
            icon={Shield}
            ariaLabel="Filter role pengguna"
            value={roleFilter}
            onChange={setRoleFilter}
            options={[
              { value: "ALL", label: `Semua Role (${users.length})`, icon: Users },
              { value: "SUPER_ADMIN", label: "SUPER_ADMIN", icon: ShieldCheck },
              { value: "ADMIN", label: "ADMIN", icon: Globe },
              { value: "GUDANG", label: "GUDANG", icon: Warehouse },
              { value: "PIC", label: "PIC", icon: Monitor },
            ]}
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="flex flex-col overflow-visible rounded-2xl bg-white ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e4e7ec] bg-[#fafbfd] text-[10.5px] font-bold tracking-wider text-[#555d68] uppercase">
              <tr>
                <th className="px-5 py-3">Nama & Username</th>
                <th className="px-5 py-3">Email (2FA OTP)</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Penempatan</th>
                <th className="px-5 py-3">Keamanan</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-slate-400"
                  >
                    Tidak ada akun staf yang sesuai filter.
                  </td>
                </tr>
              ) : (
                pagedUsers.map((u) => {
                  const isLocked =
                    u.lockedUntil && new Date(u.lockedUntil) > new Date();
                  const roleInfo = ROLE_BADGE_MAP[u.role];
                  const RoleIcon = roleInfo.icon;
                  return (
                    <tr key={u.id} className="hover:bg-[#fafbfd]">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141c27] text-[11px] font-bold text-white">
                            {u.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-[#141c27]">{u.name}</p>
                            <p className="font-mono text-[11px] text-[#555d68]">
                              @{u.username}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 font-mono text-[11px] text-[#555d68]">
                        {u.email ?? "—"}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${roleInfo.badgeClass}`}
                        >
                          <RoleIcon className="h-3 w-3" />
                          <span>{roleInfo.label}</span>
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#f8f9ff] px-2 py-0.5 text-[11px] font-semibold text-[#141c27] ring-1 ring-slate-900/[0.06]">
                          <MapPin className="h-3 w-3 text-[#f25f22]" />
                          <span>
                            {getBranchLabel(u.branch ?? "BANDUNG")}
                          </span>
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        {isLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-red-700">
                            <ShieldAlert className="h-3 w-3" />
                            TERKUNCI ({u.failedLoginAttempts}x)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            AKTIF
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <KebabMenu
                          ariaLabel={`Aksi akun ${u.username}`}
                          items={[
                            ...(isLocked
                              ? [
                                  {
                                    label: "Buka Kunci (Unlock)",
                                    icon: Unlock,
                                    onClick: () => void handleUnlock(u),
                                  },
                                ]
                              : []),
                            {
                              label: "Edit Akun",
                              icon: Pencil,
                              onClick: () =>
                                router.push(`/portal/users/${u.id}`),
                            },
                            {
                              label: "Ubah Password",
                              icon: KeyRound,
                              onClick: () => openPasswordModal(u),
                            },
                            {
                              label: "Hapus Akun",
                              icon: Trash2,
                              danger: true,
                              onClick: () => setDeleteTarget(u),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-[#e4e7ec] bg-[#fafbfd] px-5 py-3 text-xs text-[#555d68]">
          <span>
            Menampilkan <strong className="text-[#141c27]">{startIdx}</strong>–
            <strong className="text-[#141c27]">{endIdx}</strong> dari{" "}
            <strong className="text-[#141c27]">{filteredUsers.length}</strong>{" "}
            staf
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Sebelumnya
            </button>
            <span className="px-1.5 font-mono text-[11px] font-bold text-[#141c27]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {/* Change User Password Modal */}
      {passwordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitPasswordChange}
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/[0.08]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e4e7ec] bg-[#fafbfd] px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-[#141c27]">
                    Ubah Password @{passwordTarget.username}
                  </h2>
                  <p className="text-[11px] text-[#555d68]">
                    Password baru otomatis di-hash ulang dengan bcrypt sebelum
                    disimpan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-[#141c27]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              {passwordModalError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  <span>{passwordModalError}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Password Baru * (min. 6 karakter)
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required
                    minLength={6}
                    type={showNewUserPassword ? "text" : "password"}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Masukkan password baru..."
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-9 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowNewUserPassword((p) => !p)}
                    className="absolute right-2.5 cursor-pointer p-1 text-slate-400 hover:text-[#141c27]"
                  >
                    {showNewUserPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Konfirmasi Password Baru *
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required
                    minLength={6}
                    type={showNewUserPassword ? "text" : "password"}
                    value={confirmUserPassword}
                    onChange={(e) => setConfirmUserPassword(e.target.value)}
                    placeholder="Ulangi password baru..."
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#e4e7ec] bg-[#fafbfd] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setPasswordTarget(null)}
                className="cursor-pointer rounded-xl border border-[#e4e7ec] bg-white px-4 py-2 text-xs font-semibold text-[#555d68] hover:bg-slate-50"
              >
                Batal
              </button>
              <VisitigaButton type="submit" size="sm" disabled={submitting}>
                {submitting ? "Menyimpan..." : "Simpan Password Baru"}
              </VisitigaButton>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/[0.08]">
            <div className="p-6">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <h3 className="text-base font-extrabold text-[#141c27]">
                Hapus Akun Staf?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#555d68]">
                Anda yakin ingin menghapus akun{" "}
                <strong className="text-[#141c27]">{deleteTarget.name}</strong>{" "}
                (<span className="font-mono">@{deleteTarget.username}</span>)?
                Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#e4e7ec] bg-[#fafbfd] px-6 py-3.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteTarget(null)}
                className="cursor-pointer rounded-xl border border-[#e4e7ec] bg-white px-4 py-2 text-xs font-semibold text-[#555d68] hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {submitting ? "Menghapus..." : "Ya, Hapus Akun"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UsersPage() {
  return (
    <PortalShell title="Users & Roles" allowedRoles={["SUPER_ADMIN"]}>
      <UsersManagementContent />
    </PortalShell>
  );
}
