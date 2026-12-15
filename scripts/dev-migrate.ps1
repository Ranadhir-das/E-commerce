<#
.SYNOPSIS
  Applies Prisma migrations to sasa_ayurveda_dev and/or sasa_ayurveda_test
  using dedicated migration roles from local .env (never printing credentials).
#>
param(
  [ValidateSet('all', 'dev', 'test')]
  [string]$Target = 'all'
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$nodeDir = Join-Path $projectRoot '.runtime\node-v24.24.0-win-x64'
$envFile = Join-Path $projectRoot '.env'

if (-not (Test-Path $envFile)) {
  throw "Local .env file not found at $envFile."
}

$env:PATH = "$nodeDir;$env:PATH"
$env:NPM_CONFIG_CACHE = Join-Path $projectRoot '.runtime\npm-cache'

# Parse required keys without echoing secret values
$vars = @{}
foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"?([^"]*)"?\s*$') {
    $vars[$matches[1]] = $matches[2]
  }
}

Push-Location $projectRoot
try {
  if ($Target -in @('all', 'dev')) {
    if (-not $vars['DIRECT_DATABASE_URL']) { throw 'DIRECT_DATABASE_URL missing in .env' }
    Write-Output '=== Applying migrations to sasa_ayurveda_dev ==='
    $env:DIRECT_DATABASE_URL = $vars['DIRECT_DATABASE_URL']
    & npx.cmd prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Dev migration failed.' }
    & npx.cmd prisma migrate status
  }

  if ($Target -in @('all', 'test')) {
    if (-not $vars['TEST_DIRECT_DATABASE_URL']) { throw 'TEST_DIRECT_DATABASE_URL missing in .env' }
    if ($vars['TEST_DIRECT_DATABASE_URL'] -notmatch '/sasa_ayurveda_test(\?|$)') {
      throw 'Safety check failed: TEST_DIRECT_DATABASE_URL does not target sasa_ayurveda_test.'
    }
    Write-Output '=== Applying migrations to sasa_ayurveda_test ==='
    $env:DIRECT_DATABASE_URL = $vars['TEST_DIRECT_DATABASE_URL']
    & npx.cmd prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Test migration failed.' }
    & npx.cmd prisma migrate status
  }
} finally {
  Pop-Location
}
