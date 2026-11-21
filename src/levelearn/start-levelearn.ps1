param(
    # Lewati jendela worker tiruan (mis. saat worker Qwen dijalankan di Colab).
    [switch]$TanpaWorker
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

$essayPath = Join-Path $repoRoot "essay_grader-main\essay_grader-main"
$mlPath = Join-Path $repoRoot "ml_service-main\ml_service-main"
$backendPath = Join-Path $repoRoot "Backend-LeveLearn-main\Backend-LeveLearn-main"
$frontendPath = Join-Path $repoRoot "FrontendWeb-LeveLearn-main\FrontendWeb-LeveLearn-main"
$mobilePath = Join-Path $repoRoot "Mobile-LeveLearn-main\Mobile-LeveLearn-main"
$workerPython = Join-Path $repoRoot "qg_worker\.venv\Scripts\python.exe"

function Assert-PathExists {
    param(
        [string]$Path,
        [string]$Name
    )

    if (-not (Test-Path -LiteralPath $Path)) {
        throw "Folder $Name tidak ditemukan: $Path"
    }
}

function Start-LeveLearnTerminal {
    param(
        [string]$Title,
        [string]$WorkingDirectory,
        [string]$Command
    )

    # Perintah ditulis ke file .ps1 sementara lalu dibuka dengan -File.
    # Jangan pakai -EncodedCommand: di laptop ini jendela seperti itu tertahan (diblokir keamanan Windows)
    # sehingga layanan tidak pernah berjalan.
    $namaFile = ($Title -replace '[^A-Za-z0-9]+', '-').Trim('-')
    $skrip = Join-Path $env:TEMP "$namaFile.ps1"
    $isi = @"
`$Host.UI.RawUI.WindowTitle = '$Title'
Set-Location -LiteralPath '$WorkingDirectory'
$Command
"@
    Set-Content -Path $skrip -Value $isi -Encoding UTF8

    Start-Process `
        -FilePath "powershell.exe" `
        -WorkingDirectory $WorkingDirectory `
        -ArgumentList @(
            "-NoExit",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            "`"$skrip`""
        )
}

Assert-PathExists $essayPath "Essay Grader"
Assert-PathExists $mlPath "ML Service"
Assert-PathExists $backendPath "Backend"
Assert-PathExists $frontendPath "Frontend Web"
Assert-PathExists $mobilePath "Mobile"

$essayPython = Join-Path $essayPath ".venv\Scripts\python.exe"
$mlPython = Join-Path $mlPath ".venv\Scripts\python.exe"

Assert-PathExists $essayPython "Python Essay Grader"
Assert-PathExists $mlPython "Python ML Service"
if (-not $TanpaWorker) {
    Assert-PathExists $workerPython "Python Worker (qg_worker\.venv)"
}

# Layanan yang port-nya sudah dipakai (masih jalan dari sesi sebelumnya) dilewati, bukan dijalankan dua kali.
function Test-PortListening {
    param([int]$Port)
    $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1)
}

function Start-JikaBelumJalan {
    param(
        [string]$Nama,
        [int]$Port,
        [string]$Title,
        [string]$WorkingDirectory,
        [string]$Command
    )
    if (Test-PortListening $Port) {
        Write-Host "$Nama sudah berjalan di port $Port, dilewati." -ForegroundColor DarkGray
        return
    }
    Write-Host "Menjalankan $Nama pada port $Port..."
    Start-LeveLearnTerminal -Title $Title -WorkingDirectory $WorkingDirectory -Command $Command
    Start-Sleep -Seconds 2
}

$postgresService = Get-Service `
    -Name "postgresql*" `
    -ErrorAction SilentlyContinue |
    Select-Object -First 1

if ($null -eq $postgresService) {
    throw "Service PostgreSQL tidak ditemukan."
}

if ($postgresService.Status -ne "Running") {
    Write-Host "Menyalakan PostgreSQL..."
    Start-Service -Name $postgresService.Name
}

# Pakai Node 22 lewat fnm bila ada; bila tidak, Node sistem. npm.cmd dipakai (bukan npm.ps1)
# agar tidak diblokir execution policy.
$nodeSetup = @"
if (Get-Command fnm -ErrorAction SilentlyContinue) {
    fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression
    fnm use 22 | Out-Null
} else {
    Write-Host 'fnm tidak ditemukan; memakai Node sistem.' -ForegroundColor Yellow
}
Write-Host ('Node: ' + (node --version))
"@

Start-JikaBelumJalan -Nama "Essay Grader" -Port 8081 -Title "LeveLearn - Essay Grader" `
    -WorkingDirectory $essayPath `
    -Command "& '.\.venv\Scripts\python.exe' -m uvicorn app:app --host 127.0.0.1 --port 8081 --reload"

Start-JikaBelumJalan -Nama "ML Service" -Port 8000 -Title "LeveLearn - ML Service" `
    -WorkingDirectory $mlPath `
    -Command "& '.\.venv\Scripts\python.exe' -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

Start-JikaBelumJalan -Nama "Backend" -Port 7000 -Title "LeveLearn - Backend" `
    -WorkingDirectory $backendPath `
    -Command "$nodeSetup`nnpm.cmd run dev"

Start-JikaBelumJalan -Nama "Frontend Web" -Port 5173 -Title "LeveLearn - Frontend Web" `
    -WorkingDirectory $frontendPath `
    -Command "$nodeSetup`nnpm.cmd run dev"

if (-not $TanpaWorker) {
    # Worker tidak membuka port; cek lewat baris perintah proses Python.
    $workerJalan = Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -match '-m qg_worker' } | Select-Object -First 1
    if ($null -ne $workerJalan) {
        Write-Host "Worker sudah berjalan (PID $($workerJalan.ProcessId)), dilewati." -ForegroundColor DarkGray
    } else {
        Write-Host "Menjalankan Worker tiruan (mock) untuk memproses video..."
        Start-LeveLearnTerminal `
            -Title "LeveLearn - Worker (mock)" `
            -WorkingDirectory $repoRoot `
            -Command "& '.\qg_worker\.venv\Scripts\python.exe' -m qg_worker"
        Start-Sleep -Seconds 1
    }
}

Write-Host "Menjalankan Mobile Flutter di Chrome..."
Start-LeveLearnTerminal `
    -Title "LeveLearn - Mobile" `
    -WorkingDirectory $mobilePath `
    -Command "flutter run -d chrome"

Write-Host ""
Write-Host "Menunggu backend siap..."
$backendSiap = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        $ping = Invoke-RestMethod -Uri "http://127.0.0.1:7000/api/ping" -TimeoutSec 2
        if ($ping.ok) { $backendSiap = $true; break }
    } catch { }
    Start-Sleep -Seconds 1
}
if ($backendSiap) {
    Write-Host "Backend SIAP di http://127.0.0.1:7000" -ForegroundColor Green
} else {
    Write-Host "Backend BELUM menjawab setelah 60 detik. Lihat pesan error di jendela 'LeveLearn - Backend'." -ForegroundColor Red
}

Write-Host ""
Write-Host "Semua layanan sedang dijalankan."
Write-Host ""
Write-Host "Backend      : http://127.0.0.1:7000/api/ping"
Write-Host "ML Service   : http://127.0.0.1:8000/health"
Write-Host "Essay Grader : http://127.0.0.1:8081/health"
Write-Host "Frontend Web : http://localhost:5173"
Write-Host "Mobile       : akan terbuka otomatis di Chrome"
Write-Host ""
Write-Host "Login web (admin/dosen) : admin, archico, rafael, ranty   | password: password"
Write-Host "Login mobile (mahasiswa): benhard, emely, gerry, dst.     | password: password"
Write-Host "                          User 1 ... User 10              | password: 123"