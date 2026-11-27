$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $projectRoot
$env:UV_CACHE_DIR = Join-Path $projectRoot '.cache\uv'
$env:UV_PYTHON_INSTALL_DIR = Join-Path $projectRoot '.tools\python'
$pythonExe = Join-Path $projectRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonExe)) {
    if (Get-Command uv -ErrorAction SilentlyContinue) {
        uv venv --python 3.12 .venv
    } elseif (Get-Command py -ErrorAction SilentlyContinue) {
        py -3.12 -m venv .venv
    } else {
        throw 'Instale Python 3.12 por usuario ou uv. Nenhuma instalacao global sera alterada pelo projeto.'
    }
    if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel criar Python 3.12 local. Instale Python 3.12 por usuario ou uv.' }
}
if (Get-Command uv -ErrorAction SilentlyContinue) {
    uv pip install --python $pythonExe -r requirements-lock.txt
} else {
    & $pythonExe -m pip install -r requirements-lock.txt
}
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependencias Python.' }
& (Join-Path $PSScriptRoot 'setup-ffmpeg.ps1')
Push-Location -LiteralPath (Join-Path $projectRoot 'frontend')
try {
    npm.cmd ci --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'Falha no npm ci.' }
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Falha no build.' }
} finally { Pop-Location }
& $pythonExe -m scripts.diagnose
if ($LASTEXITCODE -ne 0) { throw 'Diagnostico falhou.' }
Write-Host 'Configuracao concluida. Abra Abrir Leonida Clip Studio.bat.' -ForegroundColor Cyan
