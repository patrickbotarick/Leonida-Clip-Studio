$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$fixtureRoot = Join-Path $projectRoot 'data\fixtures'
New-Item -ItemType Directory -Force -Path $fixtureRoot | Out-Null
Add-Type -AssemblyName System.Speech
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $speaker.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo }
$voices | Select-Object Name,Culture | Format-Table
$voice = $voices | Where-Object { $_.Culture.Name -eq 'pt-BR' } | Select-Object -First 1
if (-not $voice) { throw 'Nenhuma voz pt-BR instalada; nao gerar prova falsa de transcricao em portugues.' }
$speaker.SelectVoice($voice.Name)
$speaker.Rate = -1
$speaker.SetOutputToWaveFile((Join-Path $fixtureRoot 'fala-portugues.wav'))
$speaker.Speak('Hoje vamos testar o Leonida Clip Studio. Primeiro precisamos escolher a faixa do microfone. O jogo estava muito tranquilo, mas de repente apareceu um adversario. Eu achei que ia perder. Esperei atras da parede e consegui escapar no ultimo segundo. Que susto! Agora podemos rever esse momento e exportar um corte curto. Este audio foi gerado apenas para testar a transcricao em portugues. Ele nao demonstra a qualidade da selecao de momentos de gameplay.')
$speaker.Dispose()
Write-Host 'Fala sintetica local criada em data\fixtures\fala-portugues.wav.'
