$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $projectRoot
$env:UV_CACHE_DIR = Join-Path $projectRoot '.cache\uv'
$pythonExe = Join-Path $projectRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonExe)) { throw 'Configure o aplicativo primeiro.' }
Write-Host 'Instalando cuBLAS/cuDNN opcionais somente na .venv. Download aproximado: 1,2 GB. Nenhum driver ou PATH global sera alterado.'
if (Get-Command uv -ErrorAction SilentlyContinue) { uv pip install --python $pythonExe -r requirements-gpu.txt }
else { & $pythonExe -m pip install -r requirements-gpu.txt }
if ($LASTEXITCODE -ne 0) { throw 'Falha nas bibliotecas opcionais. CPU continua disponivel.' }
Write-Host 'Bibliotecas locais prontas. Execute o teste real em Configuracoes antes de considerar a GPU validada.'
