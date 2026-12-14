<#
.SYNOPSIS
  VISITIGA NOC Heartbeat & RustDesk Status Agent (Windows)
  Mengirim sinyal ONLINE + status proses & ID RustDesk ke backend VISITIGA tiap 30 detik.
  Jika PC mati / internet putus / agent berhenti > 90 detik, portal NOC otomatis menampilkan PC OFFLINE.
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$SiteId,

  [Parameter(Mandatory = $true)]
  [string]$HeartbeatUrl,

  [string]$AgentToken = "",
  [string]$AgentKey = "",
  [string]$PermanentPassword = "",
  [int]$IntervalSeconds = 30
)

function Get-RustdeskExe {
  $exeCandidates = @(
    "$env:ProgramFiles\RustDesk\rustdesk.exe",
    "${env:ProgramFiles(x86)}\RustDesk\rustdesk.exe",
    "$env:LOCALAPPDATA\RustDesk\rustdesk.exe"
  )
  $exePath = $exeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exePath) {
    $cmd = Get-Command "rustdesk.exe" -ErrorAction SilentlyContinue
    if ($cmd) { $exePath = $cmd.Source }
  }
  return $exePath
}

if ($PermanentPassword) {
  $exe = Get-RustdeskExe
  if ($exe) {
    try {
      & $exe --service 2>$null
      & $exe --password $PermanentPassword 2>$null
      Write-Host "[VISITIGA Agent] Password permanen RustDesk diterapkan (mode tanpa ACC)." -ForegroundColor Cyan
    } catch { }
  }
}

function Get-LocalRustdeskInfo {
  $running = [bool](Get-Process -Name "rustdesk" -ErrorAction SilentlyContinue)
  $exePath = Get-RustdeskExe

  $id = $null
  if ($exePath) {
    try {
      $raw = & $exePath --get-id 2>$null
      $clean = ($raw | Out-String).Trim() -replace "\s+", ""
      if ($clean -match "^[0-9]{6,15}$") {
        $id = $clean
      }
    } catch { }
  }
  return @{ running = $running; id = $id }
}

$headers = @{ "Content-Type" = "application/json" }
if ($AgentToken) {
  $headers["Authorization"] = "Bearer $AgentToken"
} elseif ($AgentKey) {
  $headers["x-noc-agent-key"] = $AgentKey
} else {
  Write-Error "Harus mengisi -AgentToken atau -AgentKey."
  exit 1
}

Write-Host "[VISITIGA Agent] Aktif untuk SiteId=$SiteId -> $HeartbeatUrl (tiap ${IntervalSeconds}s)"

while ($true) {
  try {
    $rd = Get-LocalRustdeskInfo
    $payload = @{
      rustdeskRunning = $rd.running
      agentNotes      = "PC=$env:COMPUTERNAME | RustDesk=$(if ($rd.running) { 'RUNNING' } else { 'STOPPED' })"
    }
    if ($rd.id) {
      $payload["rustdeskId"] = $rd.id
    }
    $body = $payload | ConvertTo-Json -Compress
    Invoke-RestMethod -Method Post -Uri $HeartbeatUrl -Headers $headers -Body $body -TimeoutSec 10 | Out-Null
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Heartbeat OK (RustDesk=$($rd.running), ID=$($rd.id))"
  } catch {
    Write-Warning "[$(Get-Date -Format 'HH:mm:ss')] Heartbeat gagal: $($_.Exception.Message)"
  }
  Start-Sleep -Seconds $IntervalSeconds
}
