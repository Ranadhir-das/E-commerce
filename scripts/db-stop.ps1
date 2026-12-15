<#
.SYNOPSIS
  Stops the project-isolated SASA Ayurveda PostgreSQL 18 cluster on 127.0.0.1:5433.
  Never interacts with or stops the existing system PostgreSQL service on port 5432.
#>
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pgCtl = 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe'
$dataDir = Join-Path $projectRoot '.local\postgres\data'

if (-not (Test-Path (Join-Path $dataDir 'PG_VERSION'))) {
  Write-Output "No initialized cluster at $dataDir."
  exit 0
}

$ErrorActionPreference = 'Continue'
& $pgCtl -D $dataDir status *> $null
$isRunning = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'

if (-not $isRunning) {
  Write-Output 'SASA isolated PostgreSQL cluster is already stopped.'
  exit 0
}

& $pgCtl -D $dataDir -m fast -w stop
if ($LASTEXITCODE -ne 0) {
  throw "Failed to stop isolated PostgreSQL cluster (exit $LASTEXITCODE)."
}

Write-Output 'SASA isolated PostgreSQL cluster stopped cleanly (port 5433 freed; port 5432 untouched).'
