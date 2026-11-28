$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$target = Join-Path $projectRoot '.tools\ollama'
if ((Get-Command ollama -ErrorAction SilentlyContinue) -or (Test-Path -LiteralPath (Join-Path $target 'ollama.exe'))) {
    Write-Host 'Ollama existente preservado.'
    return
}
$cache = Join-Path $projectRoot '.cache\ollama'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$archive = Join-Path $cache 'ollama-windows-amd64-0.40.19.zip'
Write-Host 'Ollama CLI oficial portable 0.40.19: aproximadamente 1,6 GiB. Sem alterar PATH ou driver.'
curl.exe --fail --location --retry 2 --output $archive 'https://github.com/ollama/ollama/releases/download/v0.40.19/ollama-windows-amd64.zip'
if ($LASTEXITCODE -ne 0) { throw 'Falha ao baixar Ollama oficial.' }
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne '0114b9f103d783b96f14390cf7f11d0fa360040b3ee9941f370fdee503cca308') { throw 'Checksum de Ollama divergente; arquivo nao sera executado.' }
Expand-Archive -LiteralPath $archive -DestinationPath $target
Write-Host 'Pronto. Execute Iniciar Ollama Local.bat. O modelo e instalado separadamente com pull confirmado.'
