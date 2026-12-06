"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { SmartFillImage } from "@/components/public/optimized-media";
import {
  AuthApiError,
  fetchActiveBrowserSession,
  getRoleDashboardPath,
  logoutAuthenticatedSession,
  requestLoginStepOne,
  requestResendEmailOtp,
  requestVerifyEmailOtp,
  saveStoredSession,
  type StoredAuthSession,
  type UserRole,
} from "@/lib/auth";

const ROLE_LOGIN_META: Record<
  UserRole,
  { badge: string; title: string; subtitle: string }
> = {
  SUPER_ADMIN: {
    badge: "PORTAL SUPER ADMIN",
    title: "Login Super Administrator",
    subtitle:
      "Akses penuh seluruh modul: CMS, Layanan Servis, NOC, Gudang, dan Manajemen Pengguna.",
  },
  ADMIN: {
    badge: "PORTAL ADMIN",
    title: "Login Admin CMS & Servis",
    subtitle:
      "Khusus pengelola Company Profile CMS dan layanan pengajuan servis.",
  },
  PIC: {
    badge: "PORTAL PIC NOC",
    title: "Login PIC NOC & Teknisi",
    subtitle:
      "Khusus teknisi & operator pemantauan NOC, CCTV, dan tiket lapangan.",
  },
  GUDANG: {
    badge: "PORTAL GUDANG",
    title: "Login Staff Gudang",
    subtitle:
      "Khusus pengelola master SKU, mutasi stok, stock opname, dan laporan.",
  },
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function describeLockTier(failedAttempts?: number): string {
  if (!failedAttempts) return "Penguncian Sementara";
  if (failedAttempts >= 10) return "Tier 3 (10x+ Gagal · Kunci 60 Menit)";
  if (failedAttempts >= 8) return "Tier 2 (8x Gagal · Kunci 15 Menit)";
  return "Tier 1 (5x Gagal · Kunci 5 Menit)";
}

export function RoleLoginView({
  expectedRole,
}: {
  expectedRole?: UserRole;
}) {
  const router = useRouter();
  const roleMeta = expectedRole ? ROLE_LOGIN_META[expectedRole] : null;

  const [existingSession, setExistingSession] =
    useState<StoredAuthSession | null>(null);
  const [step, setStep] = useState<"credentials" | "otp">("credentials");

  // Step 1 State
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2 (2FA Email OTP) State
  const [tempToken, setTempToken] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpDigits, setOtpDigits] = useState<string[]>([
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldownLeft, setResendCooldownLeft] = useState(0);
  const [remainingResends, setRemainingResends] = useState<number | null>(3);
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Shared Status & Progressive Lockout State
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [remainingTriesHint, setRemainingTriesHint] = useState<number | null>(
    null,
  );

  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const [lockTotalSeconds, setLockTotalSeconds] = useState(300);
  const [lockFailedAttempts, setLockFailedAttempts] = useState<
    number | undefined
  >(undefined);

  useEffect(() => {
    let active = true;
    void fetchActiveBrowserSession().then((session) => {
      if (active && session) {
        setExistingSession(session);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const hasActiveTimer =
      lockSecondsLeft > 0 || otpSecondsLeft > 0 || resendCooldownLeft > 0;
    if (!hasActiveTimer) return;

    const timer = setInterval(() => {
      setLockSecondsLeft((prev) => {
        if (prev <= 1) {
          if (prev === 1) {
            setErrorMessage(null);
            setInfoMessage(
              "Masa penguncian sementara telah berakhir. Silakan masukkan kredensial dengan teliti.",
            );
          }
          return 0;
        }
        return prev - 1;
      });

      setOtpSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [lockSecondsLeft, otpSecondsLeft, resendCooldownLeft]);

  const applyApiError = (err: unknown) => {
    setInfoMessage(null);

    if (err instanceof AuthApiError) {
      if (err.statusCode === 429 && err.retryAfterSeconds) {
        setLockSecondsLeft(err.retryAfterSeconds);
        setLockTotalSeconds(Math.max(err.retryAfterSeconds, 60));
        setLockFailedAttempts(err.failedAttempts);
        setRemainingTriesHint(null);
        setErrorMessage(err.message);
        return;
      }

      setRemainingTriesHint(err.remainingAttemptsBeforeLock ?? null);
      setErrorMessage(err.message);
      return;
    }

    setErrorMessage(
      err instanceof Error
        ? err.message
        : "Tidak dapat terhubung ke server autentikasi.",
    );
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSecondsLeft > 0) return;

    setErrorMessage(null);
    setInfoMessage(null);
    setRemainingTriesHint(null);
    setLoading(true);

    try {
      const res = await requestLoginStepOne({
        username: username.trim(),
        password,
      });

      setTempToken(res.tempToken);
      setMaskedEmail(res.maskedEmail);
      setOtpDigits(["", "", "", "", "", ""]);
      setOtpSecondsLeft(res.expiresInSeconds || 300);
      setResendCooldownLeft(res.resendCooldownSeconds || 60);
      setRemainingResends(3);
      setDevOtpPreview(res.devOtpPreview ?? null);
      setStep("otp");
      setInfoMessage(res.message);

      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 60);
    } catch (err) {
      applyApiError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawVal: string) => {
    const cleanDigit = rawVal.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = cleanDigit;
    setOtpDigits(next);

    if (cleanDigit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pasted) return;

    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSecondsLeft > 0) return;

    const code = otpDigits.join("");
    if (code.length !== 6) {
      setErrorMessage("Masukkan 6 digit kode OTP secara lengkap.");
      return;
    }

    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);

    try {
      const res = await requestVerifyEmailOtp({
        tempToken,
        otpCode: code,
      });
      if (expectedRole && res.user.role !== expectedRole) {
        await logoutAuthenticatedSession();
        setExistingSession(null);
        setStep("credentials");
        setTempToken("");
        setOtpDigits(["", "", "", "", "", ""]);
        setErrorMessage(
          `Akses ditolak: Akun "@${res.user.username}" memiliki role ${res.user.role}, bukan ${expectedRole}. Silakan login melalui portal ${res.user.role}.`,
        );
        return;
      }
      router.push(getRoleDashboardPath(res.user.role));
    } catch (err) {
      setOtpDigits(["", "", "", "", "", ""]);
      otpInputRefs.current[0]?.focus();
      applyApiError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldownLeft > 0 || resending || lockSecondsLeft > 0) return;

    setErrorMessage(null);
    setInfoMessage(null);
    setResending(true);

    try {
      const res = await requestResendEmailOtp({ tempToken });
      setOtpSecondsLeft(res.expiresInSeconds || 300);
      setResendCooldownLeft(res.resendCooldownSeconds || 60);
      setRemainingResends(res.remainingResends);
      setDevOtpPreview(res.devOtpPreview ?? null);
      setOtpDigits(["", "", "", "", "", ""]);
      setInfoMessage(res.message);
      otpInputRefs.current[0]?.focus();
    } catch (err) {
      applyApiError(err);
    } finally {
      setResending(false);
    }
  };

  const resetToCredentials = () => {
    setStep("credentials");
    setTempToken("");
    setOtpDigits(["", "", "", "", "", ""]);
    setErrorMessage(null);
    setInfoMessage(null);
  };

  const isLocked = lockSecondsLeft > 0;
  const lockProgressPercent =
    lockTotalSeconds > 0
      ? Math.min(100, Math.round((lockSecondsLeft / lockTotalSeconds) * 100))
      : 0;

  return (
    <div className="flex min-h-screen w-full flex-col bg-white lg:flex-row">
      {/* LEFT HALF: Full-Height Illustration & NOC Visual Showcase */}
      <aside className="relative hidden min-h-screen flex-col        justify-center overflow-hidden bg-[#090c12] px-10 py-9 text-white lg:flex lg:w-[52%] xl:w-[55%] xl:px-14">
        {/* Subtle Background Image + Architectural Grid + Glows */}
        <SmartFillImage
          src="/figma/hero-slide-1.png"
          alt=""
          sizes="55vw"
          quality={60}
          className="pointer-events-none object-cover opacity-20 mix-blend-luminosity"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#090c12]/95 via-[#0d121c]/90 to-[#141c27]/95"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(180deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#f25f22]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl"
        />

        {/* Center Pure Vector Illustration */}
        <div className="relative z-10 my-auto flex items-center justify-center py-8">
          <div className="animate-float-gentle w-full max-w-[520px]">
            <svg
              viewBox="0 0 480 270"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full drop-shadow-2xl"
              role="img"
              aria-label="Ilustrasi Ekosistem NOC Videotron & Gudang Terpadu"
            >
              {/* Main Command Monitor Frame */}
              <rect
                x="24"
                y="18"
                width="332"
                height="204"
                rx="14"
                fill="#111723"
                stroke="#263145"
                strokeWidth="1.5"
              />
              {/* Top Window Bar */}
              <rect
                x="24"
                y="18"
                width="332"
                height="28"
                rx="14"
                fill="#172030"
              />
              <circle cx="42" cy="32" r="4" fill="#ef4444" />
              <circle cx="55" cy="32" r="4" fill="#f59e0b" />
              <circle cx="68" cy="32" r="4" fill="#10b981" />
              <rect
                x="92"
                y="27"
                width="124"
                height="10"
                rx="5"
                fill="#243047"
              />

              {/* LED Videotron Cabinet Matrix Grid */}
              <rect
                x="42"
                y="60"
                width="184"
                height="108"
                rx="8"
                fill="#0b1019"
                stroke="#f25f22"
                strokeOpacity="0.45"
              />
              <line
                x1="103"
                y1="60"
                x2="103"
                y2="168"
                stroke="#1f2a3d"
                strokeDasharray="3 3"
              />
              <line
                x1="165"
                y1="60"
                x2="165"
                y2="168"
                stroke="#1f2a3d"
                strokeDasharray="3 3"
              />
              <line
                x1="42"
                y1="96"
                x2="226"
                y2="96"
                stroke="#1f2a3d"
                strokeDasharray="3 3"
              />
              <line
                x1="42"
                y1="132"
                x2="226"
                y2="132"
                stroke="#1f2a3d"
                strokeDasharray="3 3"
              />

              {/* Telemetry Signal Wave Inside Screen */}
              <path
                d="M54 142 L82 122 L108 130 L138 92 L166 108 L196 78 L214 84"
                stroke="#f25f22"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="138" cy="92" r="4" fill="#f25f22" />
              <circle cx="196" cy="78" r="4.5" fill="#34d399" />

              {/* Right Mini Telemetry Cards inside Monitor */}
              <rect
                x="240"
                y="60"
                width="98"
                height="48"
                rx="8"
                fill="#172030"
                stroke="#263145"
              />
              <circle cx="256" cy="78" r="5" fill="#10b981" />
              <rect
                x="268"
                y="74"
                width="56"
                height="7"
                rx="3.5"
                fill="#cbd5e1"
              />
              <rect
                x="252"
                y="90"
                width="72"
                height="6"
                rx="3"
                fill="#475569"
              />

              <rect
                x="240"
                y="120"
                width="98"
                height="48"
                rx="8"
                fill="#172030"
                stroke="#263145"
              />
              <rect
                x="252"
                y="132"
                width="44"
                height="7"
                rx="3.5"
                fill="#f25f22"
              />
              <rect
                x="252"
                y="146"
                width="74"
                height="6"
                rx="3"
                fill="#64748b"
              />

              {/* Bottom Status Bar */}
              <rect
                x="42"
                y="182"
                width="296"
                height="24"
                rx="6"
                fill="#151e2e"
              />
              <circle cx="56" cy="194" r="4" fill="#34d399" />
              <rect
                x="68"
                y="190"
                width="112"
                height="7"
                rx="3.5"
                fill="#94a3b8"
              />
              <rect
                x="278"
                y="188"
                width="48"
                height="12"
                rx="4"
                fill="#f25f22"
                fillOpacity="0.25"
              />

              {/* Floating 2FA Security Shield Card */}
              <rect
                x="306"
                y="138"
                width="150"
                height="112"
                rx="14"
                fill="#161f30"
                stroke="#f25f22"
                strokeWidth="1.5"
              />
              <circle
                cx="381"
                cy="176"
                r="20"
                fill="#f25f22"
                fillOpacity="0.16"
              />
              <path
                d="M381 163 L393 168 V177 C393 185 387.8 191.2 381 193.5 C374.2 191.2 369 185 369 177 V168 L381 163 Z"
                stroke="#f25f22"
                strokeWidth="2"
                fill="#f25f22"
                fillOpacity="0.25"
              />
              <path
                d="M376.5 178 L379.8 181.2 L386 174.8"
                stroke="#ffffff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* 6 OTP Dots on Shield Card */}
              <rect
                x="326"
                y="212"
                width="110"
                height="22"
                rx="6"
                fill="#0c111b"
                stroke="#2a374f"
              />
              <circle cx="341" cy="223" r="3" fill="#f25f22" />
              <circle cx="357" cy="223" r="3" fill="#f25f22" />
              <circle cx="373" cy="223" r="3" fill="#f25f22" />
              <circle cx="389" cy="223" r="3" fill="#f25f22" />
              <circle cx="405" cy="223" r="3" fill="#34d399" />
              <circle cx="421" cy="223" r="3" fill="#34d399" />
            </svg>
          </div>
        </div>

      </aside>

      {/* RIGHT HALF: Clean Full-Page Form Area (No Card Wrapper) */}
      <main className="flex flex-1 flex-col justify-between bg-white px-6 py-8 sm:px-12 lg:px-16 xl:px-24">
        {/* Mobile Top Bar (Only visible below lg) */}
        <div className="flex items-center justify-end lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#555d68] hover:text-[#141c27]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Beranda</span>
          </Link>
        </div>

        {/* Centered Form Column */}
        <div className="mx-auto my-auto w-full max-w-[400px] py-6">
          {/* Logo attached to the login form */}
          <div className="mb-6 flex justify-center">
            <Link href="/" className="inline-block">
              <img
                src="/figma/visitiga-logo.png"
                alt="Visitiga Media"
                className="h-10 w-auto object-contain"
              />
            </Link>
          </div>
          {/* Existing Active Session Notice */}
          {existingSession && step === "credentials" && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-[#eff4ff] px-3.5 py-2.5 text-xs text-[#141c27]">
              <div>
                <span className="font-semibold">Sesi aktif:</span>{" "}
                <span className="font-mono">
                  @{existingSession.user.username}
                </span>{" "}
                <span className="rounded bg-[#f25f22]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f25f22]">
                  {existingSession.user.role}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                {(!expectedRole ||
                  existingSession.user.role === expectedRole) && (
                  <button
                    type="button"
                    onClick={() => {
                      saveStoredSession(existingSession);
                      router.push(
                        getRoleDashboardPath(existingSession.user.role),
                      );
                    }}
                    className="cursor-pointer rounded bg-[#f25f22] px-2.5 py-1 font-bold text-white hover:bg-[#dc4f14]"
                  >
                    Buka Portal
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await logoutAuthenticatedSession();
                    setExistingSession(null);
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                  className="cursor-pointer font-semibold text-[#555d68] hover:text-red-600"
                >
                  {expectedRole && existingSession.user.role !== expectedRole
                    ? "Keluar & Ganti Akun"
                    : "Keluar"}
                </button>
              </div>
            </div>
          )}


          {/* Progressive Lockout Countdown Shield */}
          {isLocked && (
            <div className="mb-5 space-y-2.5 rounded-xl border border-red-200 bg-red-50/95 p-4 text-xs text-red-950">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div>
                    <p className="font-bold text-red-900">
                      Akses Dikunci Sementara
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] font-semibold text-red-700">
                      {describeLockTier(lockFailedAttempts)}
                    </p>
                  </div>
                </div>

                <div className="rounded-md bg-white px-2.5 py-1 font-mono text-sm font-bold text-red-700 border border-red-200">
                  {formatClock(lockSecondsLeft)}
                </div>
              </div>

              <p className="leading-relaxed text-red-800">
                {errorMessage ??
                  "Terlalu banyak percobaan login yang gagal. Silakan tunggu hitung mundur berakhir atau hubungi Super Administrator."}
              </p>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-red-200/80">
                <div
                  className="h-full bg-red-600 transition-all duration-1000"
                  style={{ width: `${lockProgressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Non-Lockout Error Alert */}
          {!isLocked && errorMessage && (
            <div className="mb-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="space-y-0.5">
                <p className="font-medium leading-relaxed">{errorMessage}</p>
                {remainingTriesHint !== null && (
                  <p className="font-mono text-[11px] font-bold text-red-700">
                    Sisa kesempatan sebelum terkunci: {remainingTriesHint}x
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Info / OTP Sent Notice */}
          {!isLocked && infoMessage && (
            <div className="mb-5 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <p className="leading-relaxed">{infoMessage}</p>
            </div>
          )}

          {step === "credentials" ? (
            <form
              onSubmit={handleCredentialsSubmit}
              className="animate-hero-text space-y-4"
            >
              <div className="space-y-1.5 pb-1">
                {roleMeta && (
                  <span className="inline-block rounded-full bg-[#fff4ef] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#f25f22]">
                    {roleMeta.badge}
                  </span>
                )}
                <h1 className="text-2xl font-extrabold tracking-tight text-[#141c27]">
                  {roleMeta ? roleMeta.title : "Selamat Datang Kembali"}
                </h1>
                <p className="text-[13.5px] text-[#5d5e62]">
                  {roleMeta
                    ? roleMeta.subtitle
                    : "Masuk menggunakan akun staf resmi untuk mengakses sistem operasional."}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#141c27]">
                  Username atau Email
                </label>
                <div className="relative flex items-center">
                  <User className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#64748b]" />
                  <input
                    required
                    disabled={isLocked || loading}
                    type="text"
                    autoComplete="username"
                    placeholder="Contoh: admin atau admin@visitigamedia.com"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#dbe3f2] bg-[#f8faff] py-2 pr-3.5 pl-10 text-[13.5px] text-[#141c27] placeholder:text-[#64748b]/75 focus:border-[#f25f22] focus:bg-white focus:outline-none disabled:opacity-60 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#141c27]">
                  Password
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#64748b]" />
                  <input
                    required
                    disabled={isLocked || loading}
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Masukkan password akun"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#dbe3f2] bg-[#f8faff] py-2 pr-10 pl-10 text-[13.5px] text-[#141c27] placeholder:text-[#64748b]/75 focus:border-[#f25f22] focus:bg-white focus:outline-none disabled:opacity-60 transition-colors"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? "Sembunyikan password"
                        : "Tampilkan password"
                    }
                    className="absolute right-3 cursor-pointer p-1 text-[#64748b] hover:text-[#141c27]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <VisitigaButton
                  type="submit"
                  disabled={isLocked || loading}
                  size="lg"
                  className="h-10 w-full"
                >
                  <span>
                    {loading
                      ? "Memverifikasi & Mengirim OTP..."
                      : "Lanjutkan"}
                  </span>
                </VisitigaButton>
              </div>

              <div className="flex items-center gap-2 pt-3 text-[11.5px] text-[#64748b]">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#f25f22]" />
                <span>
                  Dilindungi wajib 2FA Email OTP bagi peran SUPER ADMIN, ADMIN,
                  GUDANG, dan PIC.
                </span>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleVerifyOtpSubmit}
              className="animate-hero-text space-y-4"
            >
              <div className="space-y-1 pb-1">
                <h1 className="text-2xl font-extrabold tracking-tight text-[#141c27]">
                  Verifikasi Kode 2FA
                </h1>
                <p className="text-[13.5px] leading-relaxed text-[#5d5e62]">
                  Masukkan 6 digit kode OTP sekali pakai yang dikirimkan ke{" "}
                  <span className="font-mono font-semibold text-[#141c27]">
                    {maskedEmail}
                  </span>
                  .
                </p>
              </div>

              {devOtpPreview && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-amber-700" />
                    <span>
                      Mode Lokal · OTP:{" "}
                      <strong className="font-mono tracking-wider">
                        {devOtpPreview}
                      </strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setOtpDigits(devOtpPreview.split(""))}
                    className="cursor-pointer rounded bg-amber-200/70 px-2 py-0.5 font-bold text-amber-950 hover:bg-amber-300/70"
                  >
                    Isi Otomatis
                  </button>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      disabled={isLocked || loading || otpSecondsLeft === 0}
                      value={digit}
                      onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onPaste={handleOtpPaste}
                      aria-label={`Digit OTP ${idx + 1}`}
                      className="h-12 w-full rounded-lg border border-[#dbe3f2] bg-[#f8faff] text-center font-mono text-lg font-bold text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none disabled:opacity-50 transition-colors"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-[#64748b]">
                  <span>
                    Berlaku:{" "}
                    <strong
                      className={`font-mono ${
                        otpSecondsLeft <= 30
                          ? "text-red-600"
                          : "text-[#141c27]"
                      }`}
                    >
                      {formatClock(otpSecondsLeft)}
                    </strong>
                  </span>

                  {remainingResends !== null && (
                    <span className="font-mono text-[11px]">
                      Sisa kirim ulang: {remainingResends}x
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-1">
                <VisitigaButton
                  type="submit"
                  disabled={
                    isLocked ||
                    loading ||
                    otpDigits.join("").length !== 6 ||
                    otpSecondsLeft === 0
                  }
                  size="lg"
                  className="h-10 w-full"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {loading ? "Memverifikasi OTP..." : "Verifikasi & Masuk"}
                  </span>
                </VisitigaButton>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e4e7ec] pt-4 text-xs">
                <button
                  type="button"
                  onClick={resetToCredentials}
                  className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#555d68] hover:text-[#141c27]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Ganti Akun</span>
                </button>

                <button
                  type="button"
                  disabled={
                    resendCooldownLeft > 0 ||
                    resending ||
                    isLocked ||
                    remainingResends === 0
                  }
                  onClick={handleResendOtp}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#f25f22] hover:underline disabled:cursor-not-allowed disabled:text-[#a3a3a3] disabled:no-underline"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`}
                  />
                  <span>
                    {resendCooldownLeft > 0
                      ? `Kirim ulang (${resendCooldownLeft}d)`
                      : resending
                        ? "Mengirim ulang..."
                        : "Kirim Ulang Kode OTP"}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Minimal Footer on Right Panel */}
        <div className="text-center text-[11.5px] text-[#94a3b8]">
          © PT Visi Tiga Media — Sistem Operasional Internal Terintegrasi
        </div>
      </main>
    </div>
  );
}
