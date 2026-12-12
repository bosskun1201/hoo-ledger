# Stop only the local Java process for this checkout. local.ps1 shuts down its database in finally.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$jar = Join-Path $root 'backend\target\hoo-ledger.jar'
$running = Get-CimInstance Win32_Process -Filter "Name='java.exe'" |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains('-jar') -and $_.CommandLine.Contains($jar) }
if (!$running) { Write-Host 'No local Hoo Ledger process is running.'; exit 0 }
foreach ($app in $running) { Stop-Process -Id $app.ProcessId }
Write-Host 'Stopped the local Hoo Ledger application.'
