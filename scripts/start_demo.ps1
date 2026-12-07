<#
.SYNOPSIS
    Starts AstroSeek FastAPI backend (--workers 1) and optional Cloudflare Quick Tunnel for zero-cost demo.

.EXAMPLE
    .\scripts\start_demo.ps1 -Mode local
    .\scripts\start_demo.ps1 -Mode tunnel
#>
param(
    [ValidateSet("local", "tunnel")]
    [string]$Mode = "tunnel",
    [int]$Port = 8000,
    [switch]$WarmupClip
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

Write-Host "=== AstroSeek Laptop Backend Startup ===" -ForegroundColor Cyan

# Check corpus & indexes
if (-not (Test-Path "Datasets\metadata.csv")) {
    throw "Datasets\metadata.csv not found. Run: python app/prepare_corpus.py"
}
if (-not (Test-Path "indexes\bm25\bm25_index.json")) {
    Write-Warning "indexes\bm25\bm25_index.json not found. BM25 search will return 503."
}
if (-not (Test-Path "indexes\clip\faiss.index")) {
    Write-Warning "indexes\clip\faiss.index not found. CLIP search will return 503."
}

# Prefer offline cache if openai/clip-vit-base-patch32 is already cached locally
$HfCacheSnap = Join-Path $env:USERPROFILE ".cache\huggingface\hub\models--openai--clip-vit-base-patch32\snapshots"
if ((Test-Path $HfCacheSnap) -and (-not $env:HF_HUB_OFFLINE)) {
    $env:HF_HUB_OFFLINE = "1"
    Write-Host "[OK] Local CLIP HuggingFace cache detected (HF_HUB_OFFLINE=1)." -ForegroundColor Green
}

# Allow Vercel preview/prod domains + localhost by default during demo
if (-not $env:CORS_ORIGINS) {
    $env:CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
}
if (-not $env:CORS_ORIGIN_REGEX) {
    $env:CORS_ORIGIN_REGEX = "https://.*\.vercel\.app"
}

$EnvFileArgs = @()
if (Test-Path ".env") {
    $EnvFileArgs = @("--env-file", ".env")
}

if ($Mode -eq "local") {
    Write-Host "[INFO] Starting Uvicorn on http://127.0.0.1:$Port (--workers 1)..." -ForegroundColor Yellow
    python -m uvicorn app.api.main:app --host 127.0.0.1 --port $Port --workers 1 @EnvFileArgs
    exit $LASTEXITCODE
}

# Verify cloudflared for Quick Tunnel mode
$Cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $Cloudflared) {
    throw "cloudflared is not installed on PATH. Install Cloudflare Tunnel or run with -Mode local."
}

Write-Host "[INFO] Starting Uvicorn in background (--workers 1)..." -ForegroundColor Yellow
$UvicornArgs = @("-m", "uvicorn", "app.api.main:app", "--host", "127.0.0.1", "--port", "$Port", "--workers", "1") + $EnvFileArgs
$BackendProc = Start-Process -FilePath "python" -ArgumentList $UvicornArgs -WorkingDirectory $RepoRoot -PassThru -NoNewWindow

try {
    # Wait for /api/health
    $Ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        try {
            $Health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
            if ($Health.status -eq "ok") {
                $Ready = $true
                Write-Host "[OK] Backend healthy: bm25_ready=$($Health.bm25_ready), clip_ready=$($Health.clip_ready)" -ForegroundColor Green
                break
            }
        } catch {
            # wait for server bind
        }
    }

    if (-not $Ready) {
        throw "Backend failed to respond on http://127.0.0.1:$Port/api/health"
    }

    if ($WarmupClip -and $Health.clip_ready) {
        Write-Host "[INFO] Warming up CLIP encoder..." -ForegroundColor Yellow
        $Body = '{"query":"spiral galaxy","method":"clip","top_k":1}'
        Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/search" -Method Post -ContentType "application/json" -Body $Body -TimeoutSec 60 | Out-Null
        Write-Host "[OK] CLIP encoder warmed up." -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "[TIP] Windows power reminder: keep laptop plugged into AC power and set Sleep = Never." -ForegroundColor Cyan
    Write-Host "[INFO] Starting Cloudflare Quick Tunnel (copy the https://*.trycloudflare.com URL below)..." -ForegroundColor Yellow
    Write-Host "[INFO] Open Vercel URL with ?tunnel=https://<id>.trycloudflare.com to connect without rebuilding." -ForegroundColor Cyan
    Write-Host ""

    & cloudflared tunnel --url "http://127.0.0.1:$Port"
}
finally {
    if ($BackendProc -and (-not $BackendProc.HasExited)) {
        Write-Host "[INFO] Stopping Uvicorn backend (PID $($BackendProc.Id))..." -ForegroundColor Yellow
        Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
