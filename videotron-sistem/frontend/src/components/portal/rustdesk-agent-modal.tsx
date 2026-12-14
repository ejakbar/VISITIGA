"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Save,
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
  useNowTick,
} from "@/components/portal/pc-status-badge";
import { VisitigaButton } from "@/components/ui/visitiga-ui";

function buildAgentPs1Content(heartbeatUrl: string, agentToken: string): string {
  return `<#
  VISITIGA NOC Heartbeat & RustDesk Status Agent (Windows)
  Jalankan di PC lokasi videotron yang di-remote menggunakan RustDesk.
#>
$ErrorActionPreference = "SilentlyContinue"
$HeartbeatUrl = "${heartbeatUrl}"
$AgentToken   = "${agentToken}"
$IntervalSec  = 30

function Get-RustdeskState {
  $running = [bool](Get-Process -Name "rustdesk" -ErrorAction SilentlyContinue)
  $paths = @(
    "$env:ProgramFiles\\RustDesk\\rustdesk.exe",
    "\${env:ProgramFiles(x86)}\\RustDesk\\rustdesk.exe",
    "$env:LOCALAPPDATA\\RustDesk\\rustdesk.exe"
  )
  $exe = $paths | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exe) {
    $cmd = Get-Command "rustdesk.exe" -ErrorAction SilentlyContinue
    if ($cmd) { $exe = $cmd.Source }
  }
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
  const [agentConfig, setAgentConfig] = useState<NocSiteAgentConfigDto | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingId, setSavingId] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchNocSiteAgentConfig(site.id)
      .then((cfg) => {
        if (active) setAgentConfig(cfg);
      })
      .catch(() => {
        // Fallback tetap biarkan UI edit RustDesk ID berjalan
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

  const oneLineCommand = useMemo(() => {
    if (!agentConfig?.agentToken) return "";
    return `powershell -NoProfile -ExecutionPolicy Bypass -Command "while($true){try{$p=Get-Process rustdesk -EA 0;$b=@{rustdeskRunning=[bool]$p;agentNotes='PC='+$env:COMPUTERNAME}|ConvertTo-Json -Compress;Invoke-RestMethod -Method Post -Uri '${heartbeatUrl}' -Headers @{Authorization='Bearer ${agentConfig.agentToken}';'Content-Type'='application/json'} -Body $b -TimeoutSec 10|Out-Null;Write-Host 'PING OK' (Get-Date -Format HH:mm:ss)}catch{Write-Warning $_};Start-Sleep 30}"`;
  }, [agentConfig, heartbeatUrl]);

  const handleSaveRustdesk = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingId(true);
    setError(null);
    setFeedback(null);
    try {
      const cleanId = rustdeskId.replace(/\s+/g, "").trim();
      const updated = await updateNocSite(site.id, {
        rustdeskId: cleanId || null,
      });
      setLiveSite(updated);
      setRustdeskId(updated.rustdeskId ?? "");
      setFeedback("ID RustDesk berhasil disimpan untuk titik ini.");
      await onUpdated(updated, `ID RustDesk untuk "${updated.name}" diperbarui.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan ID RustDesk.",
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

  const handleDownloadScript = () => {
    if (!agentConfig?.agentToken) return;
    const content = buildAgentPs1Content(heartbeatUrl, agentConfig.agentToken);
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
                Konfigurasi Remote RustDesk &amp; Status PC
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

        {/* Form RustDesk ID */}
        <form onSubmit={handleSaveRustdesk} className="space-y-2.5">
          <label className="block text-xs font-semibold text-[#141c27]">
            ID RustDesk PC Tujuan
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={rustdeskId}
              onChange={(e) => setRustdeskId(e.target.value)}
              placeholder="Contoh: 182940511"
              className="h-10 flex-1 rounded-xl bg-[#eff4ff] px-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
            />
            <VisitigaButton type="submit" size="sm" disabled={savingId}>
              <Save className="h-3.5 w-3.5" />
              <span>{savingId ? "Menyimpan..." : "Simpan ID"}</span>
            </VisitigaButton>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-[#555d68]">
              Buka aplikasi RustDesk di PC videotron lalu masukkan angkanya di atas (atau jalankan agent di bawah agar terdeteksi otomatis).
            </p>
            {liveSite.rustdeskUri && (
              <a
                href={liveSite.rustdeskUri}
                className="inline-flex items-center gap-1 rounded-lg bg-[#fff4ef] px-2.5 py-1 text-[11px] font-bold text-[#f25f22] hover:bg-[#ffe5d8]"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Buka RustDesk App</span>
              </a>
            )}
          </div>
        </form>

        {/* Agent Heartbeat Setup untuk status ONLINE/OFFLINE otomatis */}
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-1.5">
            <Terminal className="h-4 w-4 text-[#f25f22]" />
            <p className="text-xs font-bold text-[#141c27]">
              Agent Monitor Online / Offline Otomatis (PC Remote Windows)
            </p>
          </div>
          <p className="text-[11px] leading-relaxed text-[#555d68]">
            Jalankan perintah/script berikut pada PC tujuan yang memakai RustDesk.
            Selama PC menyala &amp; online, agent mengirim ping tiap{" "}
            <strong>30 detik</strong> + mengecek proses RustDesk. Jika PC mati
            atau putus internet &gt; <strong>90 detik</strong>, status otomatis
            berubah menjadi <strong className="text-red-600">PC OFFLINE</strong>.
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
                      : "Salin Perintah PowerShell"}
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
