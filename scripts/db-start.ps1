<#
.SYNOPSIS
  Starts the project-isolated SASA Ayurveda PostgreSQL 18 cluster on 127.0.0.1:5433.
  Never interacts with or modifies the existing system PostgreSQL service on port 5432.
#>
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$pgIsReady = Join-Path $pgBin 'pg_isready.exe'
$dataDir = Join-Path $projectRoot '.local\postgres\data'
$logDir = Join-Path $projectRoot '.local\postgres\logs'
$logFile = Join-Path $logDir 'postgresql.log'

if (-not (Test-Path $pgCtl)) {
  throw "PostgreSQL 18 binaries not found at $pgBin"
}
if (-not (Test-Path (Join-Path $dataDir 'PG_VERSION'))) {
  throw "Project-local PostgreSQL cluster not initialized at $dataDir"
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$ErrorActionPreference = 'Continue'
& $pgIsReady -h 127.0.0.1 -p 5433 -q
$alreadyUp = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'

if ($alreadyUp) {
  Write-Output 'SASA isolated PostgreSQL cluster is already running on 127.0.0.1:5433.'
  exit 0
}

& $pgCtl -D $dataDir -l $logFile -w start
if ($LASTEXITCODE -ne 0) {
  throw "Failed to start isolated PostgreSQL cluster (exit $LASTEXITCODE). Check $logFile."
}

& $pgIsReady -h 127.0.0.1 -p 5433
Write-Output 'SASA isolated PostgreSQL cluster started cleanly on 127.0.0.1:5433.'
