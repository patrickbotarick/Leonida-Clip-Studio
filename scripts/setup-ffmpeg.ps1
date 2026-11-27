$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$toolRoot = Join-Path $projectRoot '.tools\ffmpeg'
$toolBinary = Join-Path $toolRoot 'bin\ffprobe.exe'
if (Test-Path -LiteralPath $toolBinary) { return }
if ((Get-Command ffmpeg -ErrorAction SilentlyContinue) -and (Get-Command ffprobe -ErrorAction SilentlyContinue)) { return }
$cacheRoot = Join-Path $projectRoot '.cache\ffmpeg-9.1'
New-Item -ItemType Directory -Force -Path $cacheRoot | Out-Null
$archive = Join-Path $cacheRoot 'ffmpeg.zip'
$uri = 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip'
$expectedHash = 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd'
Write-Host 'Baixando FFmpeg/FFprobe 9.1 portable para .tools (aprox. 113 MB). Sem instalacao global.'
Invoke-WebRequest -Uri $uri -OutFile $archive -UseBasicParsing
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedHash) {
    throw 'Checksum do FFmpeg divergiu. O arquivo nao sera executado.'
}
Expand-Archive -LiteralPath $archive -DestinationPath $cacheRoot -Force
$extracted = Join-Path $cacheRoot 'ffmpeg-9.1-essentials_build'
New-Item -ItemType Directory -Force -Path $toolRoot | Out-Null
Copy-Item -LiteralPath (Join-Path $extracted 'bin') -Destination $toolRoot -Recurse -Force
Copy-Item -LiteralPath (Join-Path $extracted 'LICENSE') -Destination $toolRoot -ErrorAction SilentlyContinue
Write-Host 'FFmpeg local pronto.'
