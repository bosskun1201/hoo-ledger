# An intentionally broken dependency is compiled only in an isolated copy under tmp.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$copy = Join-Path $root ('tmp\boundary-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $copy | Out-Null
Copy-Item -LiteralPath backend\pom.xml -Destination $copy
Copy-Item -LiteralPath backend\src -Destination $copy -Recurse
$probe = Join-Path $copy 'src\main\java\com\hooledger\analytics\BoundaryProbe.java'
@'
package com.hooledger.analytics;
import com.hooledger.ledger.internal.TransactionRepositoryPort;
class BoundaryProbe {
    private TransactionRepositoryPort privateStorage;
}
'@ | Set-Content -LiteralPath $probe -Encoding Ascii
Write-Host 'Probe only: Analytics -> Ledger.internal.TransactionRepositoryPort'
$log = Join-Path $copy 'probe.log'
Push-Location backend
try {
    $ErrorActionPreference = 'Continue'
    & .\mvnw.cmd -B -ntp -f "$copy\pom.xml" '-Dtest=ArchitectureTest' test *> $log
    $result = $LASTEXITCODE
} finally { Pop-Location; $ErrorActionPreference = 'Stop' }
$proof = Select-String -Path $log -Pattern "Module 'analytics' depends on module 'ledger'.*BoundaryProbe.*internal.TransactionRepositoryPort" | Select-Object -First 1
if ($result -eq 0 -or !$proof) {
    Get-Content $log -Tail 25
    throw 'Expected a Modulith boundary violation. See the log for details.'
}
Write-Host $proof.Line
Write-Host 'PASS: Modulith rejected access to a private package. The real source was never changed.'
Write-Host $log
