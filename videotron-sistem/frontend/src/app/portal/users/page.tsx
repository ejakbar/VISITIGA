"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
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
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  User,
  UserPlus,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { KebabMenu } from "@/components/ui/kebab-menu";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  BRANCH_LABELS,
  BRANCH_OPTIONS,
  type Branch,
  type UserRole,
} from "@/lib/auth";
import {
  changePortalUserPassword,
  createPortalUser,
  deletePortalUser,
  fetchPortalUsers,
  unlockPortalUser,
  updatePortalUser,
  type PortalUserDto,
} from "@/lib/portal-api";

const ROLE_BADGE_MAP: Record<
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
    desc: "Hanya mengelola Company Profile CMS & Layanan Servis",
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

const PAGE_SIZE = 10;

function UsersManagementContent() {
  const { lastEvent } = usePortalContext();
  const [users, setUsers] = useState<PortalUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "ALL">("ALL");
  const [branchFilter, setBranchFilter] = useState<Branch | "ALL">("ALL");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PortalUserDto | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<PortalUserDto | null>(null);
  const [newUserPassword, setNewUserPassword] = useState("");
  const [confirmUserPassword, setConfirmUserPassword] = useState("");
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PortalUserDto | null>(null);

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("PIC");
  const [branch, setBranch] = useState<Branch>("BANDUNG");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchPortalUsers();
      setUsers(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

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

  const openCreateModal = () => {
    setEditingUser(null);
    setName("");
    setUsername("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setRole("PIC");
    setBranch("BANDUNG");
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: PortalUserDto) => {
    setEditingUser(u);
    setName(u.name);
    setUsername(u.username);
    setEmail(u.email ?? "");
    setPassword("");
    setShowPassword(false);
    setRole(u.role);
    setBranch(u.branch ?? "BANDUNG");
    setModalError(null);
    setModalOpen(true);
  };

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

  const handleSubmitUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setModalError(null);
    setError(null);
    try {
      if (editingUser) {
        await updatePortalUser(editingUser.id, {
          name: name.trim(),
          email: email.trim() || undefined,
          role,
          branch,
          ...(password.trim() ? { password } : {}),
        });
        setFeedback(`Akun @${editingUser.username} berhasil diperbarui.`);
      } else {
        await createPortalUser({
          name: name.trim(),
          username: username.trim(),
          email: email.trim() || undefined,
          password,
          role,
          branch,
        });
        setFeedback(`Akun staf @${username.trim()} berhasil dibuat.`);
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Gagal menyimpan data akun.",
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
          <VisitigaButton type="button" size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Staf</span>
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
              ...BRANCH_OPTIONS.map((b) => ({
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
                            {BRANCH_LABELS[u.branch ?? "BANDUNG"]}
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
                              onClick: () => openEditModal(u),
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

      {/* Add / Edit Staff Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitUser}
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/[0.08]"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#e4e7ec] bg-[#fafbfd] px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
                  {editingUser ? (
                    <Pencil className="h-4 w-4" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-[#141c27]">
                    {editingUser
                      ? `Edit Akun @${editingUser.username}`
                      : "Tambah Akun Staf Internal"}
                  </h2>
                  <p className="text-[11px] text-[#555d68]">
                    Semua akun staf dilindungi wajib 2FA Email OTP saat login.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-[#141c27]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4 p-6">
              {modalError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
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
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                    Username *
                  </label>
                  <div className="relative flex items-center">
                    <AtSign className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                    <input
                      required
                      disabled={Boolean(editingUser)}
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Contoh: budi.noc"
                      className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-3 pl-9 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                    Email (untuk 2FA OTP)
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@visitigamedia.com"
                      className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-3 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Peran / Hak Akses (Role) *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    ["SUPER_ADMIN", "ADMIN", "GUDANG", "PIC"] as const
                  ).map((r) => {
                    const info = ROLE_BADGE_MAP[r];
                    const RIcon = info.icon;
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                          active
                            ? "border-[#f25f22] bg-[#fff4ef]/60"
                            : "border-[#e4e7ec] bg-white hover:bg-[#f8f9ff]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                            active
                              ? "bg-[#f25f22] text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <RIcon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`font-mono text-[11px] font-bold ${
                              active ? "text-[#f25f22]" : "text-[#141c27]"
                            }`}
                          >
                            {info.label}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#555d68]">
                            {info.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Penempatan Cabang *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {BRANCH_OPTIONS.map((b) => {
                    const active = branch === b.value;
                    return (
                      <button
                        key={b.value}
                        type="button"
                        onClick={() => setBranch(b.value)}
                        className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          active
                            ? "border-[#f25f22] bg-[#fff4ef]/70 text-[#f25f22]"
                            : "border-[#e4e7ec] bg-white text-[#141c27] hover:bg-[#f8f9ff]"
                        }`}
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>{b.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  {editingUser
                    ? "Password Baru (opsional)"
                    : "Password * (min. 6 karakter)"}
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    required={!editingUser}
                    type={showPassword ? "text" : "password"}
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      editingUser
                        ? "Kosongkan jika tidak ingin mengubah password"
                        : "Minimal 6 karakter"
                    }
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] pr-9 pl-9 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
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

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-[#e4e7ec] bg-[#fafbfd] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#e4e7ec] bg-white px-4 py-2 text-xs font-semibold text-[#555d68] hover:bg-slate-50"
              >
                Batal
              </button>
              <VisitigaButton type="submit" size="sm" disabled={submitting}>
                {submitting
                  ? "Menyimpan..."
                  : editingUser
                    ? "Simpan Perubahan"
                    : "Buat Akun Staf"}
              </VisitigaButton>
            </div>
          </form>
        </div>
      )}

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
