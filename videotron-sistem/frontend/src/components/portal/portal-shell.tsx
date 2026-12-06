"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Box,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  FileBarChart2,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Settings,
  Ticket,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { resolveBackendMediaUrl } from "@/lib/api";
import {
  BRANCH_OPTIONS,
  SESSION_STORAGE_KEY,
  fetchAuthenticatedProfile,
  formatBranchLabel,
  getRoleDashboardPath,
  getRoleLoginPath,
  getStoredSession,
  logoutAuthenticatedSession,
  saveStoredSession,
  type AuthUser,
  type UserRole,
} from "@/lib/auth";
import { fetchBranches, type BranchOfficeDto } from "@/lib/portal-api";
import { getRealtimeSocket } from "@/lib/socket";

export interface RealtimeNotification {
  id: string;
  event: string;
  title: string;
  message: string;
  targetRoles: UserRole[];
  data?: unknown;
  timestamp: string;
  read?: boolean;
}

interface PortalContextValue {
  user: AuthUser;
  socketConnected: boolean;
  notifications: RealtimeNotification[];
  lastEvent: RealtimeNotification | null;
  markAllRead: () => void;
  updateUser: (nextUser: AuthUser) => void;
  branches: BranchOfficeDto[];
  branchOptions: ReadonlyArray<{ value: string; label: string }>;
  getBranchLabel: (code?: string | null) => string;
  refreshBranches: () => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function usePortalContext(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error("usePortalContext must be used inside <PortalShell>");
  }
  return ctx;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "RINGKASAN",
    items: [
      {
        label: "Dashboard",
        href: "/portal",
        icon: LayoutDashboard,
        roles: ["SUPER_ADMIN", "ADMIN", "GUDANG", "PIC"],
      },
    ],
  },
  {
    title: "WEBSITE PUBLIK",
    items: [
      {
        label: "Company Profile CMS",
        href: "/portal/cms",
        icon: Globe,
        roles: ["SUPER_ADMIN", "ADMIN"],
      },
    ],
  },
  {
    title: "LAYANAN SERVIS",
    items: [
      {
        label: "Pengajuan Servis",
        href: "/portal/service-requests",
        icon: FileText,
        roles: ["SUPER_ADMIN", "ADMIN"],
      },
      {
        label: "Tiket Servis & NOC",
        href: "/portal/tickets",
        icon: Ticket,
        roles: ["SUPER_ADMIN", "ADMIN", "PIC"],
      },
    ],
  },
  {
    title: "GUDANG & INVENTARIS",
    items: [
      {
        label: "Ringkasan Gudang",
        href: "/portal/warehouse",
        icon: Warehouse,
        roles: ["SUPER_ADMIN", "GUDANG"],
      },
      {
        label: "Master Barang (SKU)",
        href: "/portal/warehouse/master",
        icon: Box,
        roles: ["SUPER_ADMIN", "GUDANG"],
      },
      {
        label: "Mutasi Stok",
        href: "/portal/warehouse/movements",
        icon: ArrowLeftRight,
        roles: ["SUPER_ADMIN", "GUDANG"],
      },
      {
        label: "Stock Opname",
        href: "/portal/warehouse/opname",
        icon: ClipboardCheck,
        roles: ["SUPER_ADMIN", "GUDANG"],
      },
      {
        label: "Laporan Bulanan",
        href: "/portal/warehouse/reports",
        icon: FileBarChart2,
        roles: ["SUPER_ADMIN", "GUDANG"],
      },
    ],
  },
  {
    title: "NOC VIDEOTRON",
    items: [
      {
        label: "Peta Indonesia NOC",
        href: "/portal/noc",
        icon: MapIcon,
        roles: ["SUPER_ADMIN", "ADMIN", "PIC"],
      },
      {
        label: "Daftar Site NOC",
        href: "/portal/noc/sites",
        icon: Box,
        roles: ["SUPER_ADMIN", "ADMIN", "PIC"],
      },
      {
        label: "Tiket Gangguan NOC",
        href: "/portal/tickets?type=NOC_INTERNAL",
        icon: Activity,
        roles: ["SUPER_ADMIN"],
      },
    ],
  },
  {
    title: "ADMINISTRASI",
    items: [
      {
        label: "Pengguna & Peran",
        href: "/portal/users",
        icon: Users,
        roles: ["SUPER_ADMIN"],
      },
      {
        label: "Kantor Cabang",
        href: "/portal/branches",
        icon: Building2,
        roles: ["SUPER_ADMIN"],
      },
    ],
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Administrator",
  ADMIN: "Admin CMS & Servis",
  GUDANG: "Staff Gudang",
  PIC: "PIC NOC & Teknisi",
};

function SidebarNav({
  visibleGroups,
  dark = false,
  onNavigate,
}: {
  visibleGroups: NavGroup[];
  dark?: boolean;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentType = searchParams.get("type");
  const hasNocTicketNav = visibleGroups.some((g) =>
    g.items.some((item) => item.href === "/portal/tickets?type=NOC_INTERNAL"),
  );

  const isItemActive = (href: string) => {
    const [basePath, queryStr] = href.split("?");
    if (!queryStr) {
      if (
        basePath === "/portal" ||
        basePath === "/portal/super-admin" ||
        basePath === "/portal/admin" ||
        basePath === "/portal/pic" ||
        basePath === "/portal/gudang"
      ) {
        return pathname === basePath;
      }
      if (basePath === "/portal/noc") {
        return pathname === "/portal/noc";
      }
      if (basePath === "/portal/noc/sites") {
        return pathname.startsWith("/portal/noc/sites") || (pathname.startsWith("/portal/noc/") && pathname !== "/portal/noc");
      }
      if (basePath === "/portal/tickets") {
        if (hasNocTicketNav && currentType === "NOC_INTERNAL") return false;
        return pathname === "/portal/tickets" || pathname.startsWith("/portal/tickets/");
      }
      return pathname === basePath;
    }
    if (pathname !== basePath) return false;
    const targetParams = new URLSearchParams(queryStr);
    for (const [k, v] of targetParams.entries()) {
      if (searchParams.get(k) !== v) return false;
    }
    return true;
  };

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of visibleGroups) {
      initial[g.title] = g.items.some((item) => isItemActive(item.href));
    }
    return initial;
  });

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const g of visibleGroups) {
        if (g.items.some((item) => isItemActive(item.href))) {
          next[g.title] = true;
        }
      }
      return next;
    });
  }, [pathname, currentType, visibleGroups]);

  const toggleGroup = (title: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  return (
    <nav className="space-y-2 px-3 py-4">
      {visibleGroups.map((group) => {
        const isSingleItem = group.items.length <= 1;
        const hasActiveChild = group.items.some((item) =>
          isItemActive(item.href),
        );
        const isOpen = isSingleItem || Boolean(openGroups[group.title]);

        return (
          <div
            key={group.title}
            className={`rounded-xl transition-colors ${
              !isSingleItem && isOpen
                ? dark
                  ? "bg-white/[0.03] pb-1.5"
                  : "bg-[#f8f9ff]/70 pb-1.5"
                : ""
            }`}
          >
            {isSingleItem ? (
              <p
                className={`px-2.5 pt-1 pb-1 text-[10px] font-bold tracking-wider ${
                  dark ? "text-slate-400" : "text-[#64748b]"
                }`}
              >
                {group.title}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => toggleGroup(group.title)}
                aria-expanded={isOpen}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left text-[10.5px] font-bold tracking-wider transition-colors ${
                  hasActiveChild
                    ? dark
                      ? "text-[#ff8b5e]"
                      : "text-[#f25f22]"
                    : dark
                      ? "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                      : "text-[#64748b] hover:bg-[#f8f9ff] hover:text-[#141c27]"
                }`}
              >
                <span className="truncate">{group.title}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            )}

            {isOpen && (
              <div
                className={`${isSingleItem ? "" : "mt-0.5 px-1"} space-y-0.5`}
              >
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-colors ${
                        active
                          ? dark
                            ? "bg-[#f25f22] font-semibold text-white shadow-sm"
                            : "bg-[#fff4ef] font-semibold text-[#f25f22]"
                          : dark
                            ? "font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                            : "font-medium text-[#555d68] hover:bg-white hover:text-[#141c27]"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? dark
                              ? "text-white"
                              : "text-[#f25f22]"
                            : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function PortalShell({
  title,
  children,
  allowedRoles,
}: {
  title: string;
  children: ReactNode;
  allowedRoles?: UserRole[];
}) {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);
  const [lastEvent, setLastEvent] = useState<RealtimeNotification | null>(null);
  const [toastEvent, setToastEvent] = useState<RealtimeNotification | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const [branches, setBranches] = useState<BranchOfficeDto[]>([]);

  const refreshBranches = useCallback(async () => {
    try {
      const list = await fetchBranches(false);
      setBranches(list);
    } catch {
      // Gunakan fallback BRANCH_OPTIONS jika gagal memuat daftar cabang
    }
  }, []);

  const branchOptions = useMemo(() => {
    if (branches.length === 0) return BRANCH_OPTIONS;
    return branches.map((b) => ({
      value: b.code,
      label: formatBranchLabel(b.code, branches),
    }));
  }, [branches]);

  const getBranchLabel = useCallback(
    (code?: string | null) => formatBranchLabel(code, branches),
    [branches],
  );

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (!profileMenuRef.current?.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    let mounted = true;
    let cleanupSocket: (() => void) | undefined;

    async function initSession() {
      const cached = getStoredSession();
      if (!cached) {
        router.replace("/login");
        return;
      }

      const freshProfile = await fetchAuthenticatedProfile();
      if (!mounted) return;

      if (!freshProfile) {
        router.replace("/login");
        return;
      }

      setUser(freshProfile);
      setChecking(false);
      void refreshBranches();

      let currentSessionKey = `${freshProfile.id}:${freshProfile.role}`;
      const syncActiveSession = async () => {
        const stored = getStoredSession();
        if (!stored) {
          setUser(null);
          router.replace("/login");
          return;
        }
        const nextKey = `${stored.user.id}:${stored.user.role}`;
        if (nextKey === currentSessionKey) return;
        const latestProfile = await fetchAuthenticatedProfile();
        if (!mounted) return;
        if (!latestProfile) {
          router.replace("/login");
          return;
        }
        currentSessionKey = `${latestProfile.id}:${latestProfile.role}`;
        setUser(latestProfile);
      };

      const onStorage = (e: StorageEvent) => {
        if (e.key === SESSION_STORAGE_KEY || e.key === null) {
          void syncActiveSession();
        }
      };
      const onFocus = () => {
        void syncActiveSession();
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener("focus", onFocus);

      const socket = getRealtimeSocket({
        role: freshProfile.role,
        userId: freshProfile.id,
      });
      setSocketConnected(socket.connected);

      let hasConnectedOnce = socket.connected;

      const onConnect = () => {
        setSocketConnected(true);
        socket.emit("joinRole", {
          role: freshProfile.role,
          userId: freshProfile.id,
        });
        if (hasConnectedOnce) {
          setLastEvent({
            id: `reconnect-${Date.now()}`,
            event: "socket.reconnected",
            title: "Sinkronisasi Otomatis",
            message: "",
            targetRoles: [],
            timestamp: new Date().toISOString(),
          });
        }
        hasConnectedOnce = true;
      };
      const onDisconnect = () => setSocketConnected(false);

      const onDataChanged = (payload: {
        id?: string;
        entity?: string;
        action?: string;
        timestamp?: string;
      }) => {
        if (payload?.entity === "branch") {
          void refreshBranches();
        }
        setLastEvent({
          id: payload?.id ?? `sync-${Date.now()}`,
          event: `data.changed:${payload?.entity ?? "all"}:${payload?.action ?? "update"}`,
          title: "Data Diperbarui",
          message: "",
          targetRoles: [],
          data: payload,
          timestamp: payload?.timestamp ?? new Date().toISOString(),
        });
      };

      const onNotification = (payload: RealtimeNotification) => {
        setLastEvent(payload);
        if (
          payload.targetRoles?.length &&
          !payload.targetRoles.includes(freshProfile.role) &&
          freshProfile.role !== "SUPER_ADMIN"
        ) {
          return;
        }
        setNotifications((prev) => [
          { ...payload, read: false },
          ...prev.slice(0, 29),
        ]);
        setToastEvent(payload);
      };

      socket.on("connect", onConnect);
      socket.on("disconnect", onDisconnect);
      socket.on("notification", onNotification);
      socket.on("data.changed", onDataChanged);

      cleanupSocket = () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("focus", onFocus);
        socket.off("connect", onConnect);
        socket.off("disconnect", onDisconnect);
        socket.off("notification", onNotification);
        socket.off("data.changed", onDataChanged);
      };
    }

    void initSession();
    return () => {
      mounted = false;
      cleanupSocket?.();
    };
  }, [router, refreshBranches]);

  useEffect(() => {
    if (!toastEvent) return;
    const timer = setTimeout(() => setToastEvent(null), 5500);
    return () => clearTimeout(timer);
  }, [toastEvent]);

  const visibleGroups = useMemo(() => {
    if (!user) return [];
    const dashboardHref = getRoleDashboardPath(user.role);
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items
        .filter((item) => item.roles.includes(user.role))
        .map((item) =>
          item.href === "/portal" ? { ...item, href: dashboardHref } : item,
        ),
    })).filter((group) => group.items.length > 0);
  }, [user]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleLogout = async () => {
    const loginPath = user ? getRoleLoginPath(user.role) : "/login";
    await logoutAuthenticatedSession();
    router.replace(loginPath);
  };

  const updateUser = (nextUser: AuthUser) => {
    setUser(nextUser);
    saveStoredSession({ user: nextUser });
  };

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f9ff] text-xs font-semibold text-[#555d68]">
        Memuat portal...
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f8f9ff] px-6 text-center">
        <p className="text-base font-bold text-[#141c27]">
          Akses Ditolak (RBAC)
        </p>
        <p className="max-w-md text-xs text-[#555d68]">
          Peran akun Anda (<span className="font-mono font-bold">{user.role}</span>)
          tidak memiliki izin untuk membuka halaman ini.
        </p>
        <Link
          href={getRoleDashboardPath(user.role)}
          className="rounded-lg bg-[#f25f22] px-4 py-2 text-xs font-semibold text-white hover:bg-[#dc4f14]"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  const isPicDarkTheme = false;

  const renderSidebarContent = () => (
    <div
      className={`flex h-full flex-col justify-between ${
        isPicDarkTheme ? "bg-[#141c27] text-white" : "bg-white text-[#141c27]"
      }`}
    >
      <div>
        <div
          className={`flex h-15 items-center justify-between border-b px-4 ${
            isPicDarkTheme ? "border-white/10" : "border-[#e4e7ec]"
          }`}
        >
          <Link href={getRoleDashboardPath(user.role)} className="flex items-center gap-2.5">
            <img
              src="/figma/visitiga-logo.png"
              alt="Visitiga Media"
              className={`h-7 w-auto object-contain ${
                isPicDarkTheme ? "brightness-0 invert" : ""
              }`}
            />
            <span
              className={`border-l pl-2.5 text-xs font-bold tracking-tight ${
                isPicDarkTheme
                  ? "border-white/15 text-white"
                  : "border-[#e4e7ec] text-[#141c27]"
              }`}
            >
              {isPicDarkTheme ? (
                <>
                  V-NOC <span className="text-[#f25f22]">CORE</span>
                </>
              ) : (
                <>
                  Portal <span className="text-[#f25f22]">Internal</span>
                </>
              )}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <Suspense
          fallback={<div className="p-4 text-xs text-slate-400">Memuat menu...</div>}
        >
          <SidebarNav
            visibleGroups={visibleGroups}
            dark={isPicDarkTheme}
            onNavigate={() => setMobileMenuOpen(false)}
          />
        </Suspense>
      </div>
    </div>
  );

  return (
    <PortalContext.Provider
      value={{
        user,
        socketConnected,
        notifications,
        lastEvent,
        markAllRead,
        updateUser,
        branches,
        branchOptions,
        getBranchLabel,
        refreshBranches,
      }}
    >
      <div className="flex min-h-screen bg-[#f8f9ff] text-[#141c27] print:block print:bg-white">
        <aside className="hidden w-60 shrink-0 border-r border-[#e4e7ec] bg-white lg:block print:hidden">
          <div className="sticky top-0 h-screen overflow-y-auto">
            {renderSidebarContent()}
          </div>
        </aside>

        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 h-full w-64 bg-white shadow-xl">
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col print:block">
          <header className="sticky top-0 z-30 flex h-15 items-center justify-between border-b border-[#e4e7ec] bg-white/95 px-4 backdrop-blur-sm sm:px-6 print:hidden">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-[#e4e7ec] p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
                aria-label="Buka menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="text-sm font-bold text-[#141c27]">{title}</span>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e4e7ec] bg-white text-[#555d68] hover:border-[#f25f22] hover:text-[#f25f22]"
                  aria-label="Notifikasi"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f25f22] px-1 font-mono text-[9px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#e4e7ec] bg-white p-3.5 shadow-xl">
                    <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs font-bold text-[#141c27]">
                        Notifikasi
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="cursor-pointer text-[11px] font-semibold text-[#f25f22] hover:underline"
                        >
                          Tandai dibaca
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        Belum ada notifikasi masuk pada sesi ini.
                      </p>
                    ) : (
                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-xl border p-2.5 text-xs ${n.read
                              ? "border-slate-100 bg-white"
                              : "border-orange-200/70 bg-[#fff4ef]/70"
                              }`}
                          >
                            <p className="font-semibold text-[#141c27]">
                              {n.title}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[#555d68]">
                              {n.message}
                            </p>
                            <p className="mt-1 font-mono text-[10px] text-slate-400">
                              {new Date(n.timestamp).toLocaleTimeString("id-ID")}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div
                ref={profileMenuRef}
                className="relative border-l border-[#e4e7ec] pl-2.5"
              >
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-[#f8f9ff]"
                >
                  {user.avatarUrl ? (
                    <img
                      src={resolveBackendMediaUrl(user.avatarUrl) ?? user.avatarUrl}
                      alt={user.name}
                      className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-900/10"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141c27] text-xs font-bold text-white">
                      {user.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="hidden text-left sm:block">
                    <p className="text-xs font-semibold leading-tight text-[#141c27]">
                      {user.name}
                    </p>
                    <p className="text-[10px] leading-tight text-[#555d68]">
                      {ROLE_LABELS[user.role]}
                      {user.branch ? ` · ${getBranchLabel(user.branch)}` : ""}
                    </p>
                  </div>
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-[#e4e7ec] bg-white shadow-xl"
                  >
                    <div className="border-b border-slate-100 bg-[#fafbfd] px-3.5 py-2.5">
                      <p className="truncate text-xs font-bold text-[#141c27]">
                        {user.name}
                      </p>
                      <p className="truncate font-mono text-[10.5px] text-[#555d68]">
                        @{user.username}
                      </p>
                    </div>

                    <div className="p-1.5">
                      <Link
                        href="/portal/profile"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#141c27] transition-colors hover:bg-[#fff4ef] hover:text-[#f25f22]"
                      >
                        <Settings className="h-3.5 w-3.5 shrink-0 text-[#f25f22]" />
                        <span>Setting</span>
                      </Link>
                    </div>

                    <div className="border-t border-slate-100 p-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void handleLogout();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
                      >
                        <LogOut className="h-3.5 w-3.5 shrink-0" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
        </div>
      </div>

      {toastEvent && (
        <div className="fixed right-5 bottom-5 z-50 max-w-sm rounded-2xl border border-[#e4e7ec] bg-white p-3.5 shadow-xl print:hidden">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#f25f22]" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#141c27]">
                {toastEvent.title}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#555d68]">
                {toastEvent.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToastEvent(null)}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </PortalContext.Provider>
  );
}
