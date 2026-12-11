# Guardian AI - one-command startup.
# Run this after restarting your computer (or any time something looks down)
# before opening the app. It brings up Docker/MongoDB, the backend, and the
# AI service, waits for each to actually respond, then starts the frontend.
#
# The backend/ML service also auto-start at Windows login via Scheduled Tasks,
# but that only fires on a real login - not on sleep/resume - so this script
# is the reliable fallback: it force-restarts anything that isn't actually
# responding, regardless of what Task Scheduler's stale status says.

$ErrorActionPreference = "Continue"

function Wait-Http200($url, $label, $timeoutSec = 90) {
    $elapsed = 0
    while ($elapsed -lt $timeoutSec) {
        try {
            $resp = Invoke-WebRequest -Uri $url -TimeoutSec 3 -UseBasicParsing -ErrorAction Stop
            if ($resp.StatusCode -eq 200) {
                Write-Host "[ok] $label is up" -ForegroundColor Green
                return $true
            }
        } catch {}
        Start-Sleep -Seconds 2
        $elapsed += 2
    }
    Write-Host "[!!] $label did not come up within ${timeoutSec}s - check the logs in %LOCALAPPDATA%\GuardianAI" -ForegroundColor Red
    return $false
}

Write-Host "=== 1/4: Docker Desktop ===" -ForegroundColor Cyan
if (-not (Get-Process "Docker Desktop" -ErrorAction SilentlyContinue)) {
    Write-Host "Starting Docker Desktop..."
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
}
$dockerReady = $false
for ($i = 0; $i -lt 60; $i++) {
    docker info *> $null
    if ($LASTEXITCODE -eq 0) { $dockerReady = $true; break }
    Start-Sleep -Seconds 3
}
if ($dockerReady) { Write-Host "[ok] Docker engine is ready" -ForegroundColor Green }
else { Write-Host "[!!] Docker engine never became ready - the rest of this will likely fail" -ForegroundColor Red }

Write-Host "=== 2/4: MongoDB ===" -ForegroundColor Cyan
docker start guardian-mongo *> $null
Start-Sleep -Seconds 2

Write-Host "=== 3/4: Backend API ===" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "http://localhost:5000/api/health" -TimeoutSec 3 -UseBasicParsing -ErrorAction Stop
    $backendAlreadyUp = ($resp.StatusCode -eq 200)
} catch { $backendAlreadyUp = $false }

if (-not $backendAlreadyUp) {
    Write-Host "Backend not responding - restarting its scheduled task..."
    Stop-ScheduledTask -TaskName "GuardianAI-Backend" -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Start-ScheduledTask -TaskName "GuardianAI-Backend"
}
Wait-Http200 "http://localhost:5000/api/health" "Backend API" | Out-Null

Write-Host "=== 4/4: AI service (voice/weapon detection) ===" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "http://localhost:8000/health" -TimeoutSec 3 -UseBasicParsing -ErrorAction Stop
    $mlAlreadyUp = ($resp.StatusCode -eq 200)
} catch { $mlAlreadyUp = $false }

if (-not $mlAlreadyUp) {
    Write-Host "AI service not responding - restarting its scheduled task..."
    Stop-ScheduledTask -TaskName "GuardianAI-MLService" -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Start-ScheduledTask -TaskName "GuardianAI-MLService"
}
Wait-Http200 "http://localhost:8000/health" "AI service" | Out-Null

Write-Host ""
Write-Host "All backend services checked. Starting the app (Ctrl+C to stop)..." -ForegroundColor Cyan
Write-Host ""

Set-Location "C:\Safety App-AI\client"
npm run dev
