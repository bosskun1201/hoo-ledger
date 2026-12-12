param([switch]$Build, [switch]$DatabaseOnly, [switch]$StopDatabase)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$root = (Get-Location).Path
$localDir = Join-Path $root '.local'
$pg = Join-Path $localDir 'postgres17'
$dataDir = Join-Path $localDir 'data17'
$secret = Join-Path $localDir 'db-password'
$pgCtl = Join-Path $pg 'bin\pg_ctl.exe'
$jar = Join-Path $root 'backend\target\hoo-ledger.jar'

function Assert-HooSuccess([string]$action) {
    if ($LASTEXITCODE -ne 0) { throw "$action failed (exit code $LASTEXITCODE)." }
}
function Stop-HooDatabase {
    & $pgCtl -D $dataDir -w -m fast stop
    Assert-HooSuccess 'Stopping PostgreSQL'
}

if ($StopDatabase) { Stop-HooDatabase; exit 0 }
if (!$DatabaseOnly) {
    $running = Get-CimInstance Win32_Process -Filter "Name='java.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine.Contains($jar) }
    if ($running) {
        Write-Host 'Hoo Ledger is already running at http://localhost:8080. Stop it before rebuilding.'
        if ($Build) { exit 1 }
        exit 0
    }
}
if (!$DatabaseOnly -and ($Build -or !(Test-Path -LiteralPath $jar))) {
    & npm.cmd ci --prefix frontend --no-fund --no-audit
    Assert-HooSuccess 'Installing npm packages'
    & npm.cmd run build --prefix frontend
    Assert-HooSuccess 'Building the web app'
    Push-Location backend
    try {
        & .\mvnw.cmd -B -ntp clean package
        Assert-HooSuccess 'Packaging the API'
    } finally { Pop-Location }
}

# Local development only. No installation, system service or global environment changes.
if (!(Test-Path -LiteralPath $pgCtl)) {
    New-Item -ItemType Directory -Force -Path $pg | Out-Null
    $archive = Join-Path $localDir 'postgres.jar'
    $url = 'https://repo.maven.apache.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-windows-amd64/17.10.0/embedded-postgres-binaries-windows-amd64-17.10.0.jar'
    if (!(Test-Path -LiteralPath $archive)) {
        & curl.exe -fsSL $url -o $archive
        Assert-HooSuccess 'Downloading PostgreSQL'
    }
    if ((Get-FileHash -LiteralPath $archive).Hash -ne 'F418C95DAA6473F05D5129803FDB674D49FB472EE5C94039D408C941F50A9721') {
        throw 'Unexpected PostgreSQL archive checksum.'
    }
    & tar.exe -xf $archive -C $localDir postgres-windows-x86_64.txz
    Assert-HooSuccess 'Opening PostgreSQL archive'
    & tar.exe -xf "$localDir\postgres-windows-x86_64.txz" -C $pg
    Assert-HooSuccess 'Unpacking PostgreSQL'
}
if (!(Test-Path -LiteralPath "$dataDir\PG_VERSION")) {
    [Guid]::NewGuid().ToString('N') | Set-Content -Encoding Ascii -LiteralPath $secret
    & "$pg\bin\initdb.exe" -D $dataDir -U hooledger --encoding=UTF8 --locale=C --auth=scram-sha-256 "--pwfile=$secret"
    Assert-HooSuccess 'Initializing PostgreSQL'
}
& $pgCtl -D $dataDir status | Out-Null
if ($LASTEXITCODE -ne 0) {
    & $pgCtl -D $dataDir -l "$localDir\postgres.log" -o '-h 127.0.0.1 -p 55432' -w start
    Assert-HooSuccess 'Starting PostgreSQL'
}
if ($DatabaseOnly) { exit 0 }
$env:SPRING_DATASOURCE_URL = 'jdbc:postgresql://127.0.0.1:55432/postgres'
$env:SPRING_DATASOURCE_USERNAME = 'hooledger'
$env:SPRING_DATASOURCE_PASSWORD = Get-Content -LiteralPath $secret -First 1
Write-Host 'Hoo Ledger   http://localhost:8080   |   Press Ctrl+C to stop.'
try {
    & java -jar $jar
    if ($LASTEXITCODE -notin @(0, -1073741510, -1)) { Assert-HooSuccess 'Running Hoo Ledger' }
} finally { Stop-HooDatabase }
