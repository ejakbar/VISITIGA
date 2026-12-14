"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Monitor,
  Save,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { BACKEND_PUBLIC_URL } from "@/lib/api";
import {
  fetchNocSiteAgentConfig,
  triggerSiteHeartbeat,
  updateNocSite,
  type NocSiteAgentConfigDto,
  type VideotronSiteDto,
} from "@/lib/portal-api";
import {
  formatHeartbeatAge,
  PcStatusBadge,
  RustdeskPasswordCopyButton,
  useNowTick,
} from "@/components/portal/pc-status-badge";
import { VisitigaButton } from "@/components/ui/visitiga-ui";

function escapePsSingleQuotes(val: string): string {
  return val.replace(/'/g, "''");
}

function encodePowerShellCommand(script: string): string {
  if (typeof window === "undefined") return "";
  const bytes = new Uint8Array(script.length * 2);
  for (let i = 0; i < script.length; i += 1) {
    const code = script.charCodeAt(i);
    bytes[i * 2] = code & 0xff;
    bytes[i * 2 + 1] = (code >> 8) & 0xff;
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function buildAgentPs1Content(
  heartbeatUrl: string,
  agentToken: string,
  permanentPassword?: string,
): string {
  const safePw = permanentPassword
    ? escapePsSingleQuotes(permanentPassword)
    : "";
  const passwordSnippet = safePw
    ? `
# Set Password Permanen RustDesk untuk Unattended Access (memerlukan Run as Administrator)
$rdExe = Get-RustdeskExe
if ($rdExe) {
  & $rdExe --service 2>$null
  & $rdExe --password '${safePw}' 2>$null
  Write-Host "[VISITIGA Agent] Password permanen RustDesk diterapkan (mode tanpa ACC)." -ForegroundColor Cyan
}`
    : "";

  return `<#
  VISITIGA NOC Heartbeat & RustDesk Unattended Agent (Windows)
  Jalankan di PC lokasi videotron yang di-remote menggunakan RustDesk.
#>
$ErrorActionPreference = "SilentlyContinue"
$HeartbeatUrl = "${heartbeatUrl}"
$AgentToken   = "${agentToken}"
$IntervalSec  = 30

function Get-RustdeskExe {
  $paths = @(
    "$env:ProgramFiles\\RustDesk\\rustdesk.exe",
    "\${env:ProgramFiles(x86)}\\RustDesk\\rustdesk.exe",
    "$env:LOCALAPPDATA\\RustDesk\\rustdesk.exe"
  )
  $found = $paths | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $found) {
    $cmd = Get-Command "rustdesk.exe" -ErrorAction SilentlyContinue
    if ($cmd) { $found = $cmd.Source }
  }
  return $found
}
${passwordSnippet}

function Get-RustdeskState {
  $running = [bool](Get-Process -Name "rustdesk" -ErrorAction SilentlyContinue)
  $exe = Get-RustdeskExe
  $rdId = $null
  if ($exe) {
    $raw = (& $exe --get-id 2>$null | Out-String).Trim() -replace "\\s+", ""
    if ($raw -match "^[0-9]{6,15}$") { $rdId = $raw }
  }
  return @{ running = $running; id = $rdId }
}

$Headers = @{
  "Content-Type"  = "application/json"
  "Authorization" = "Bearer $AgentToken"
}

Write-Host "[VISITIGA Agent] Aktif -> $HeartbeatUrl (tiap $IntervalSec detik)" -ForegroundColor Green
while ($true) {
  try {
    $rd = Get-RustdeskState
    $payload = @{
      rustdeskRunning = $rd.running
      agentNotes      = "PC=$env:COMPUTERNAME | RustDesk=$(if ($rd.running) { 'RUNNING' } else { 'STOPPED' })"
    }
    if ($rd.id) { $payload["rustdeskId"] = $rd.id }
    $body = $payload | ConvertTo-Json -Compress
    Invoke-RestMethod -Method Post -Uri $HeartbeatUrl -Headers $Headers -Body $body -TimeoutSec 10 | Out-Null
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] ONLINE terkirim (RustDesk=$($rd.running), ID=$($rd.id))"
  } catch {
    Write-Warning "[$(Get-Date -Format 'HH:mm:ss')] Gagal kirim ping: $($_.Exception.Message)"
  }
  Start-Sleep -Seconds $IntervalSec
}
`;
}

export function RustdeskAgentModal({
  site,
  onClose,
  onUpdated,
}: {
  site: VideotronSiteDto;
  onClose: () => void;
  onUpdated: (updated: VideotronSiteDto, message?: string) => Promise<void> | void;
}) {
  const nowMs = useNowTick(10_000);
  const [liveSite, setLiveSite] = useState<VideotronSiteDto>(site);
  const [rustdeskId, setRustdeskId] = useState(site.rustdeskId ?? "");
  const [rustdeskPassword, setRustdeskPassword] = useState(
    site.rustdeskPassword ?? "",
  );
  const [showPassword, setShowPassword] = useState(false);
  const [agentConfig, setAgentConfig] = useState<NocSiteAgentConfigDto | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingId, setSavingId] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedPwCmd, setCopiedPwCmd] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchNocSiteAgentConfig(site.id)
      .then((cfg) => {
        if (active) setAgentConfig(cfg);
      })
      .catch(() => {
        // Fallback tetap biarkan UI edit RustDesk berjalan
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, [site.id]);

  const heartbeatUrl = useMemo(() => {
    const base = BACKEND_PUBLIC_URL.startsWith("http")
      ? BACKEND_PUBLIC_URL
      : typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:4000";
    return `${base}/noc/sites/${site.id}/heartbeat`;
  }, [site.id]);

  const cleanPasswordForCmd = rustdeskPassword.trim();
  const setPasswordCommand = useMemo(() => {
    if (!cleanPasswordForCmd) return "";
    const escaped = escapePsSingleQuotes(cleanPasswordForCmd);
    return `$rd="$env:ProgramFiles\\RustDesk\\rustdesk.exe"; if(!(Test-Path $rd)){$rd="$env:LOCALAPPDATA\\RustDesk\\rustdesk.exe"}; & $rd --service; & $rd --password '${escaped}'; Write-Host "Password permanen RustDesk aktif!"`;
  }, [cleanPasswordForCmd]);

  const oneLineCommand = useMemo(() => {
    if (!agentConfig?.agentToken) return "";
    const psBody = `$ProgressPreference='SilentlyContinue';while($true){try{$p=Get-Process rustdesk -EA 0;$b=@{rustdeskRunning=[bool]$p;agentNotes=('PC='+$env:COMPUTERNAME)}|ConvertTo-Json -Compress;Invoke-RestMethod -Method Post -Uri '${heartbeatUrl}' -Headers @{Authorization='Bearer ${agentConfig.agentToken}';'Content-Type'='application/json'} -Body $b -TimeoutSec 10|Out-Null;Write-Host ('['+(Get-Date -Format 'HH:mm:ss')+'] Heartbeat ONLINE terkirim')}catch{Write-Warning $_};Start-Sleep 30}`;
    const encoded = encodePowerShellCommand(psBody);
    return encoded
      ? `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`
      : "";
  }, [agentConfig, heartbeatUrl]);

  const handleSaveRustdesk = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingId(true);
    setError(null);
    setFeedback(null);
    try {
      const cleanId = rustdeskId.replace(/\s+/g, "").trim();
      const cleanPw = rustdeskPassword.trim();
      const updated = await updateNocSite(site.id, {
        rustdeskId: cleanId || null,
        rustdeskPassword: cleanPw || null,
      });
      setLiveSite(updated);
      setRustdeskId(updated.rustdeskId ?? "");
      setRustdeskPassword(updated.rustdeskPassword ?? "");
      setFeedback(
        "ID & Password permanen RustDesk tersimpan (terenkripsi AES-256-GCM).",
      );
      await onUpdated(
        updated,
        `Konfigurasi RustDesk untuk "${updated.name}" diperbarui.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan konfigurasi RustDesk.",
      );
    } finally {
      setSavingId(false);
    }
  };

  const handleTestPing = async () => {
    setPinging(true);
    setError(null);
    setFeedback(null);
    try {
      const cleanId = rustdeskId.replace(/\s+/g, "").trim();
      const updated = await triggerSiteHeartbeat(site.id, {
        ...(cleanId ? { rustdeskId: cleanId } : {}),
        agentNotes: "Manual ping uji coba dari portal NOC",
      });
      setLiveSite(updated);
      setFeedback("Ping berhasil! Status PC saat ini terbaca ONLINE (90 detik TTL).");
      await onUpdated(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengirim ping heartbeat.",
      );
    } finally {
      setPinging(false);
    }
  };

  const handleCopyCommand = async () => {
    if (!oneLineCommand) return;
    await navigator.clipboard.writeText(oneLineCommand);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const handleCopyPwCommand = async () => {
    if (!setPasswordCommand) return;
    await navigator.clipboard.writeText(setPasswordCommand);
    setCopiedPwCmd(true);
    setTimeout(() => setCopiedPwCmd(false), 2000);
  };

  const handleDownloadScript = () => {
    if (!agentConfig?.agentToken) return;
    const content = buildAgentPs1Content(
      heartbeatUrl,
      agentConfig.agentToken,
      cleanPasswordForCmd || undefined,
    );
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = site.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    a.href = url;
    a.download = `visitiga-noc-agent-${slug || "site"}.ps1`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
              <Monitor className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#141c27]">
                Konfigurasi Remote RustDesk &amp; Unattended Password
              </h2>
              <p className="text-[11px] text-[#555d68]">{liveSite.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            aria-label="Tutup modal RustDesk"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status Live PC */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8f9ff] px-3.5 py-2.5">
          <div className="space-y-0.5">
            <p className="font-mono text-[10px] font-bold text-[#555d68]">
              STATUS KONEKSI PC REMOTE
            </p>
            <div className="flex items-center gap-2">
              <PcStatusBadge site={liveSite} nowMs={nowMs} />
              <span className="font-mono text-[10.5px] text-[#555d68]">
                ({formatHeartbeatAge(liveSite, nowMs)})
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={pinging}
            onClick={() => void handleTestPing()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:opacity-50"
          >
            <Activity className="h-3.5 w-3.5 text-[#f25f22]" />
            <span>{pinging ? "Mengirim..." : "Test Ping Online"}</span>
          </button>
        </div>

        {feedback && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {feedback}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Form RustDesk ID + Permanent Password */}
        <form onSubmit={handleSaveRustdesk} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#141c27]">
              ID RustDesk PC Tujuan
            </label>
            <input
              type="text"
              value={rustdeskId}
              onChange={(e) => setRustdeskId(e.target.value)}
              placeholder="Contoh: 182940511"
              className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#141c27]">
              <KeyRound className="h-3.5 w-3.5 text-[#f25f22]" />
              <span>Password Aplikasi RustDesk (Tanpa ACC · Bukan Password Windows/OS)</span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={rustdeskPassword}
                onChange={(e) => setRustdeskPassword(e.target.value)}
                placeholder="Password permanen aplikasi RustDesk..."
                className="h-10 w-full rounded-xl bg-[#eff4ff] pr-10 pl-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-[#141c27]"
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#555d68]">
              Ini adalah <strong>Permanent Password aplikasi RustDesk</strong> (bukan password login Windows/OS). Disimpan terenkripsi untuk disalin teknisi saat remote tanpa ACC.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-2">
              {liveSite.rustdeskPassword && (
                <RustdeskPasswordCopyButton password={liveSite.rustdeskPassword} />
              )}
              {liveSite.rustdeskUri && (
                <a
                  href={liveSite.rustdeskUri}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#fff4ef] px-2.5 py-1.5 text-[11px] font-bold text-[#f25f22] hover:bg-[#ffe5d8]"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Buka RustDesk App</span>
                </a>
              )}
            </div>
            <VisitigaButton type="submit" size="sm" disabled={savingId}>
              <Save className="h-3.5 w-3.5" />
              <span>{savingId ? "Menyimpan..." : "Simpan ID & Password"}</span>
            </VisitigaButton>
          </div>
        </form>

        {/* Setup Password Permanen di PC Tujuan (Sekali saja saat pemasangan) */}
        {setPasswordCommand && (
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Opsional: Set Password Aplikasi RustDesk via CLI</span>
            </div>
            <p className="text-[11px] text-emerald-900">
              Jika belum mengatur <em>Set permanent password</em> langsung di menu{" "}
              <strong>Settings → Security → Unlock</strong> aplikasi RustDesk PC tujuan, perintah ini menyetel <strong>password aplikasi RustDesk</strong> (bukan password OS) dari PowerShell (Run as Admin):
            </p>
            <button
              type="button"
              onClick={() => void handleCopyPwCommand()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50"
            >
              {copiedPwCmd ? (
                <Check className="h-3 w-3 text-emerald-600" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>
                {copiedPwCmd
                  ? "Perintah Password Disalin!"
                  : "Salin Perintah Set Password (--password)"}
              </span>
            </button>
          </div>
        )}

        {/* Agent Heartbeat Setup untuk status ONLINE/OFFLINE otomatis */}
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-1.5">
            <Terminal className="h-4 w-4 text-[#f25f22]" />
            <p className="text-xs font-bold text-[#141c27]">
              Agent Monitor Online / Offline Otomatis (PC Remote Windows)
            </p>
          </div>
          <p className="text-[11px] leading-relaxed text-[#555d68]">
            Tombol <strong>Test Ping Online</strong> di atas hanya mengirim 1×
            ping (tahan 90 detik). Agar status tetap{" "}
            <strong className="text-emerald-700">PC ONLINE</strong> secara
            otomatis tiap 30 detik, perintah PowerShell atau file{" "}
            <code>.ps1</code> di bawah harus dibiarkan berjalan di PC tujuan
            (bisa lewat PowerShell, CMD, atau Task Scheduler saat Windows
            menyala).
          </p>

          {loadingConfig ? (
            <div className="rounded-xl bg-slate-50 px-3 py-3 text-center text-[11px] text-slate-500">
              Menyiapkan token agent aman untuk site ini...
            </div>
          ) : agentConfig ? (
            <div className="space-y-2">
              <div className="rounded-xl border border-slate-200 bg-slate-900 p-2.5 font-mono text-[10px] leading-relaxed text-emerald-300">
                <p className="line-clamp-3 break-all">{oneLineCommand}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCommand()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                >
                  {copiedCmd ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedCmd
                      ? "Perintah Disalin!"
                      : "Salin Perintah Heartbeat"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadScript}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#141c27] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Script Agent (.ps1)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              Token agent hanya tersedia untuk akun <strong>PIC</strong> atau{" "}
              <strong>Super Admin</strong>.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
