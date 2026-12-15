<#
.SYNOPSIS
  Reports health of the project-isolated SASA Ayurveda PostgreSQL 18 cluster (127.0.0.1:5433).
#>
$ErrorActionPreference = 'Continue'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pgCtl = 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe'
$pgIsReady = 'C:\Program Files\PostgreSQL\18\bin\pg_isready.exe'
$dataDir = Join-Path $projectRoot '.local\postgres\data'

& $pgCtl -D $dataDir status
& $pgIsReady -h 127.0.0.1 -p 5433
