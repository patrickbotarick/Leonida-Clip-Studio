$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$local = Join-Path $projectRoot '.tools\ollama\ollama.exe'
if (-not (Test-Path -LiteralPath $local)) { throw 'Execute scripts/setup-ollama.ps1 primeiro ou inicie seu Ollama existente.' }
$env:OLLAMA_MODELS = Join-Path $projectRoot 'data\ollama-models'
$env:OLLAMA_HOST = '127.0.0.1:11434'
& $local serve
