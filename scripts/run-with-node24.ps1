<#
.SYNOPSIS
  Runs a command using the project-isolated Node.js 24.24.0 LTS runtime
  without modifying system-wide Node.js or PATH.
.EXAMPLE
  .\scripts\run-with-node24.ps1 npm run test:unit
#>
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$nodeDir = Join-Path $projectRoot '.runtime\node-v24.24.0-win-x64'

if (-not (Test-Path (Join-Path $nodeDir 'node.exe'))) {
  throw "Isolated Node 24 LTS runtime not found at $nodeDir"
}

$env:PATH = "$nodeDir;$env:PATH"
$env:NPM_CONFIG_CACHE = Join-Path $projectRoot '.runtime\npm-cache'
$env:NODE_OPTIONS = '--max-old-space-size=2048'

if ($args.Count -eq 0) {
  Write-Output "Isolated Node: $(& (Join-Path $nodeDir 'node.exe') --version)"
  Write-Output "Isolated npm : $(& (Join-Path $nodeDir 'npm.cmd') --version)"
  exit 0
}

$cmd = $args[0]
$cmdArgs = @()
if ($args.Count -gt 1) {
  $cmdArgs = $args[1..($args.Count - 1)]
}

Push-Location $projectRoot
try {
  & $cmd @cmdArgs
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
