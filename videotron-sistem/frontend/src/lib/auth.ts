import { API_BASE_URL } from "@/lib/api";

export type UserRole = "SUPER_ADMIN" | "ADMIN" | "GUDANG" | "PIC";
export type Branch = string;

export const BRANCH_LABELS: Record<string, string> = {
  BANDUNG: "Bandung (Pusat)",
  JAKARTA: "Jakarta",
  YOGYAKARTA: "Yogyakarta",
  SURABAYA: "Surabaya",
};

export const BRANCH_OPTIONS: ReadonlyArray<{ value: Branch; label: string }> = [
  { value: "BANDUNG", label: "Bandung (Pusat)" },
  { value: "JAKARTA", label: "Jakarta" },
  { value: "YOGYAKARTA", label: "Yogyakarta" },
  { value: "SURABAYA", label: "Surabaya" },
];

export function formatBranchLabel(
  code?: string | null,
  branches?: ReadonlyArray<{ code: string; name: string; city?: string | null }>,
): string {
  if (!code) return "-";
  const normalized = code.trim().toUpperCase();
  const matched = branches?.find((b) => b.code.toUpperCase() === normalized);
  if (matched) {
    return matched.name.replace(/^Cabang\s+/i, "");
  }
  if (BRANCH_LABELS[normalized]) {
    return BRANCH_LABELS[normalized];
  }
  return normalized
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  avatarUrl?: string | null;
  role: UserRole;
  branch?: Branch;
  twoFactorEnabled?: boolean;
  lastLoginAt?: string | null;
}

export interface StoredAuthSession {
  user: AuthUser;
  accessToken: string;
  sid?: string;
}

export interface LoginStepOneResponse {
  requiresTwoFactor: boolean;
  method: "EMAIL_OTP";
  maskedEmail: string;
  tempToken: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  message: string;
  devOtpPreview?: string;
}

export interface ResendOtpResponse {
  requiresTwoFactor: boolean;
  method: "EMAIL_OTP";
  maskedEmail: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  remainingResends: number;
  message: string;
  devOtpPreview?: string;
}

export interface VerifyTwoFactorResponse {
  sid?: string;
  accessToken: string;
  tokenType: string;
  expiresIn: string;
  user: AuthUser;
}

export class AuthApiError extends Error {
  statusCode: number;
  failedAttempts?: number;
  remainingAttemptsBeforeLock?: number;
  retryAfterSeconds?: number;
  lockedUntil?: string;

  constructor(params: {
    message: string;
    statusCode: number;
    failedAttempts?: number;
    remainingAttemptsBeforeLock?: number;
    retryAfterSeconds?: number;
    lockedUntil?: string;
  }) {
    super(params.message);
    this.name = "AuthApiError";
    this.statusCode = params.statusCode;
    this.failedAttempts = params.failedAttempts;
    this.remainingAttemptsBeforeLock = params.remainingAttemptsBeforeLock;
    this.retryAfterSeconds = params.retryAfterSeconds;
    this.lockedUntil = params.lockedUntil;
  }
}

export const SESSION_STORAGE_KEY = "visitiga_internal_session";

export function getStoredSession(): StoredAuthSession | null {
  if (typeof window === "undefined") return null;
  // Bersihkan sisa sesi lama di localStorage agar sesi tidak pernah dibagi antar tab
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
  const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!parsed?.user || !parsed?.accessToken) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed as StoredAuthSession;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredAuthSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
  window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
  window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
}

async function parseAuthResponse<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMsg = Array.isArray(body?.message)
      ? body.message.join(", ")
      : typeof body?.message === "string"
        ? body.message
        : "Permintaan autentikasi gagal diproses.";

    throw new AuthApiError({
      message: rawMsg,
      statusCode: res.status,
      failedAttempts:
        typeof body?.failedAttempts === "number"
          ? body.failedAttempts
          : undefined,
      remainingAttemptsBeforeLock:
        typeof body?.remainingAttemptsBeforeLock === "number"
          ? body.remainingAttemptsBeforeLock
          : undefined,
      retryAfterSeconds:
        typeof body?.retryAfterSeconds === "number"
          ? body.retryAfterSeconds
          : undefined,
      lockedUntil:
        typeof body?.lockedUntil === "string" ? body.lockedUntil : undefined,
    });
  }
  return body as T;
}

export async function requestLoginStepOne(payload: {
  username: string;
  password: string;
}): Promise<LoginStepOneResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseAuthResponse<LoginStepOneResponse>(res);
}

export async function requestVerifyEmailOtp(payload: {
  tempToken: string;
  otpCode: string;
}): Promise<VerifyTwoFactorResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/2fa/verify`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const verified = await parseAuthResponse<VerifyTwoFactorResponse>(res);
  saveStoredSession({
    user: verified.user,
    accessToken: verified.accessToken,
    sid: verified.sid,
  });
  return verified;
}

export async function requestResendEmailOtp(payload: {
  tempToken: string;
}): Promise<ResendOtpResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/2fa/resend`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseAuthResponse<ResendOtpResponse>(res);
}

let activeRefreshPromise: Promise<StoredAuthSession | null> | null = null;

export async function refreshStoredSession(): Promise<StoredAuthSession | null> {
  if (activeRefreshPromise) return activeRefreshPromise;

  activeRefreshPromise = (async () => {
    const current = getStoredSession();
    if (!current?.accessToken) {
      clearStoredSession();
      return null;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(current.sid ? { sid: current.sid } : {}),
      });

      if (!res.ok) {
        clearStoredSession();
        return null;
      }

      const data = (await res.json()) as VerifyTwoFactorResponse;
      const nextSession: StoredAuthSession = {
        user: data.user,
        accessToken: data.accessToken,
        sid: data.sid ?? current.sid,
      };
      saveStoredSession(nextSession);
      return nextSession;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function authenticatedFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const session = getStoredSession();
  if (!session?.accessToken) {
    return new Response(
      JSON.stringify({ message: "Sesi tab tidak ditemukan. Silakan login." }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const url =
    path.startsWith("http") || path.startsWith(`${API_BASE_URL}/`)
      ? path
      : `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;

  const firstHeaders = new Headers(init.headers);
  firstHeaders.set("Authorization", `Bearer ${session.accessToken}`);

  const firstRes = await fetch(url, {
    ...init,
    headers: firstHeaders,
    credentials: "include",
  });
  if (firstRes.status !== 401) {
    return firstRes;
  }

  const refreshed = await refreshStoredSession();
  if (!refreshed?.accessToken) {
    return firstRes;
  }

  const retryHeaders = new Headers(init.headers);
  retryHeaders.set("Authorization", `Bearer ${refreshed.accessToken}`);

  return fetch(url, {
    ...init,
    headers: retryHeaders,
    credentials: "include",
  });
}

export async function fetchAuthenticatedProfile(): Promise<AuthUser | null> {
  const res = await authenticatedFetch("/auth/me", { cache: "no-store" });
  if (!res.ok) return null;
  const user = (await res.json()) as AuthUser;
  const current = getStoredSession();
  if (current?.accessToken) {
    saveStoredSession({ ...current, user });
  }
  return user;
}

export async function fetchActiveBrowserSession(): Promise<StoredAuthSession | null> {
  const stored = getStoredSession();
  if (stored) return stored;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/session`, {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<StoredAuthSession>;
    if (!data?.user || !data?.accessToken) return null;
    return {
      user: data.user,
      accessToken: data.accessToken,
      sid: data.sid,
    };
  } catch {
    return null;
  }
}

export async function logoutAuthenticatedSession(): Promise<void> {
  const session = getStoredSession();
  try {
    if (session?.accessToken) {
      await authenticatedFetch("/auth/logout", {
        method: "POST",
      });
    } else {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    }
  } catch {
    // Abaikan kendala jaringan saat pembersihan sesi lokal
  } finally {
    clearStoredSession();
  }
}

export function getRoleDashboardPath(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/portal/super-admin";
    case "ADMIN":
      return "/portal/admin";
    case "PIC":
      return "/portal/pic";
    case "GUDANG":
      return "/portal/gudang";
  }
}

export function getRoleLoginPath(_role?: UserRole): string {
  return "/login";
}
