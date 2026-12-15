<#
.SYNOPSIS
  Starts isolated PostgreSQL (127.0.0.1:5433) and launches the Next.js development server
  on 127.0.0.1:3000 using the project-isolated Node.js 24.24.0 LTS runtime.
#>
param(
  [int]$Port = 3000
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$nodeDir = Join-Path $projectRoot '.runtime\node-v24.24.0-win-x64'

& (Join-Path $PSScriptRoot 'db-start.ps1')

$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  throw "Local port $Port is already occupied. Pass -Port <freePort>."
}

$env:PATH = "$nodeDir;$env:PATH"
$env:NPM_CONFIG_CACHE = Join-Path $projectRoot '.runtime\npm-cache'
$env:NODE_OPTIONS = '--max-old-space-size=2048'

Push-Location $projectRoot
try {
  Write-Output "Starting SASA Ayurveda local preview at http://127.0.0.1:$Port ..."
  & npx.cmd next dev -H 127.0.0.1 -p $Port
} finally {
  Pop-Location
}
