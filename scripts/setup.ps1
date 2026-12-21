param([switch]$Gpu)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath "$PSScriptRoot\.."
if ($Gpu) {node scripts/setup.mjs --gpu} else {node scripts/setup.mjs}
if ($LASTEXITCODE) { throw 'Engine setup failed. Check downloads and network access.' }
