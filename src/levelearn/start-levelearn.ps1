Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

$essayPath = Join-Path $repoRoot "essay_grader-main\essay_grader-main"
$mlPath = Join-Path $repoRoot "ml_service-main\ml_service-main"
$backendPath = Join-Path $repoRoot "Backend-LeveLearn-main\Backend-LeveLearn-main"
$frontendPath = Join-Path $repoRoot "FrontendWeb-LeveLearn-main\FrontendWeb-LeveLearn-main"
$mobilePath = Join-Path $repoRoot "Mobile-LeveLearn-main\Mobile-LeveLearn-main"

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

    $startupCommand = @"
`$Host.UI.RawUI.WindowTitle = '$Title'
Set-Location -LiteralPath '$WorkingDirectory'
$Command
"@

    $commandBytes = [System.Text.Encoding]::Unicode.GetBytes(
        $startupCommand
    )

    $encodedCommand = [Convert]::ToBase64String(
        $commandBytes
    )

    Start-Process `
        -FilePath "powershell.exe" `
        -WorkingDirectory $WorkingDirectory `
        -ArgumentList @(
            "-NoExit",
            "-EncodedCommand",
            $encodedCommand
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

$nodeSetup = @"
fnm env --use-on-cd --shell powershell |
    Out-String |
    Invoke-Expression
fnm use 22 | Out-Null
"@

Write-Host "Menjalankan Essay Grader pada port 8081..."
Start-LeveLearnTerminal `
    -Title "LeveLearn - Essay Grader" `
    -WorkingDirectory $essayPath `
    -Command "& '.\.venv\Scripts\python.exe' -m uvicorn app:app --host 127.0.0.1 --port 8081 --reload"

Start-Sleep -Seconds 1

Write-Host "Menjalankan ML Service pada port 8000..."
Start-LeveLearnTerminal `
    -Title "LeveLearn - ML Service" `
    -WorkingDirectory $mlPath `
    -Command "& '.\.venv\Scripts\python.exe' -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

Start-Sleep -Seconds 1

Write-Host "Menjalankan Backend pada port 7000..."
Start-LeveLearnTerminal `
    -Title "LeveLearn - Backend" `
    -WorkingDirectory $backendPath `
    -Command "$nodeSetup`nnpm run dev"

Start-Sleep -Seconds 2

Write-Host "Menjalankan Frontend Web pada port 5173..."
Start-LeveLearnTerminal `
    -Title "LeveLearn - Frontend Web" `
    -WorkingDirectory $frontendPath `
    -Command "$nodeSetup`nnpm run dev"

Start-Sleep -Seconds 2

Write-Host "Menjalankan Mobile Flutter di Chrome..."
Start-LeveLearnTerminal `
    -Title "LeveLearn - Mobile" `
    -WorkingDirectory $mobilePath `
    -Command "flutter run -d chrome"

Write-Host ""
Write-Host "Semua layanan sedang dijalankan."
Write-Host ""
Write-Host "Backend      : http://127.0.0.1:7000/api/ping"
Write-Host "ML Service   : http://127.0.0.1:8000/health"
Write-Host "Essay Grader : http://127.0.0.1:8081/health"
Write-Host "Frontend Web : http://localhost:5173"
Write-Host "Mobile       : akan terbuka otomatis di Chrome"