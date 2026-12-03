<#
.SYNOPSIS
  Construye y despliega el stack de staging de CanchaDirecta.

.DESCRIPTION
  Construye las imagenes de backend y frontend con el tag indicado, levanta el
  stack aislado `canchadirecta-staging` (compose.yml + compose.mysql.yml +
  compose.staging.yml), espera el healthcheck del backend y ejecuta el smoke
  completo contra los puertos de staging.

  Solo marca el tag como "ultimo bueno" (deploy/.last-good-tag) cuando el
  despliegue y el smoke terminan correctamente. Antes de sobrescribirlo guarda
  el tag anterior en deploy/.last-good-tag.previous para que rollback.ps1 pueda
  volver a el.

.PARAMETER Tag
  Tag de las imagenes. Por defecto el hash corto del commit actual
  (git rev-parse --short HEAD).

.EXAMPLE
  .\scripts\deploy-staging.ps1

.EXAMPLE
  .\scripts\deploy-staging.ps1 -Tag v1.2.0
#>
[CmdletBinding()]
param(
  [string]$Tag = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$proyecto = 'canchadirecta-staging'
$envFile = Join-Path $root '.env'
$jwk = Join-Path $root '.secrets\jwt-signing-key.jwk'
$deployDir = Join-Path $root 'deploy'
$lastGood = Join-Path $deployDir '.last-good-tag'
$previous = "$lastGood.previous"

# Puertos de staging (los mismos defaults de compose.staging.yml).
$backendPort = if ($env:STAGING_BACKEND_PORT) { [int]$env:STAGING_BACKEND_PORT } else { 8099 }
$frontendPort = if ($env:STAGING_FRONTEND_PORT) { [int]$env:STAGING_FRONTEND_PORT } else { 8093 }
$mysqlPort = if ($env:STAGING_MYSQL_PORT) { [int]$env:STAGING_MYSQL_PORT } else { 3319 }

function Comprobar-Codigo([string]$que) {
  if ($LASTEXITCODE -ne 0) { throw "$que termino con codigo $LASTEXITCODE" }
}

Push-Location $root
try {
  if (-not $Tag) {
    # Se evita canalizar a Select-Object: cortar el pipeline antes de tiempo deja
    # $LASTEXITCODE en -1 aunque git haya respondido bien.
    $salidaGit = & git rev-parse --short HEAD 2>$null
    $codigoGit = $LASTEXITCODE
    $Tag = @($salidaGit)[0]
    if ($codigoGit -ne 0 -or -not $Tag) {
      throw 'No se pudo obtener el tag desde git. Indique -Tag explicitamente.'
    }
    $Tag = "$Tag".Trim()
  }
  if ($Tag -notmatch '^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$') {
    throw "Tag invalido para Docker: '$Tag'. Use letras, numeros, '_', '.' o '-'."
  }
  if (-not (Test-Path $envFile)) {
    throw "Falta $envFile con las variables de base de datos/servicios."
  }
  if (-not (Test-Path $jwk)) {
    throw "Falta $jwk. Ejecute scripts/jwt-key-bootstrap.ps1 antes de desplegar."
  }

  Write-Host "== Despliegue staging :: tag $Tag ==" -ForegroundColor Cyan

  Write-Host "[1/5] Construyendo backend canchadirecta/backend:$Tag ..." -ForegroundColor Cyan
  & docker build -t "canchadirecta/backend:$Tag" -f backend/Dockerfile backend
  Comprobar-Codigo 'docker build (backend)'

  Write-Host "[2/5] Construyendo frontend canchadirecta/frontend:$Tag ..." -ForegroundColor Cyan
  & docker build -t "canchadirecta/frontend:$Tag" -f frontend/Dockerfile frontend
  Comprobar-Codigo 'docker build (frontend)'

  # Compose interpola las imagenes con estas variables.
  $env:CD_BACKEND_IMAGE = "canchadirecta/backend:$Tag"
  $env:CD_FRONTEND_IMAGE = "canchadirecta/frontend:$Tag"

  $composeArgs = @(
    'compose', '--env-file', $envFile, '-p', $proyecto,
    '-f', 'compose.yml', '-f', 'compose.mysql.yml', '-f', 'compose.staging.yml'
  )

  Write-Host "[3/5] Levantando stack $proyecto ..." -ForegroundColor Cyan
  & docker @composeArgs up -d --remove-orphans
  Comprobar-Codigo 'docker compose up'

  Write-Host '[4/5] Esperando healthcheck del backend ...' -ForegroundColor Cyan
  $backendId = (& docker @composeArgs ps -q backend | Select-Object -First 1).Trim()
  if (-not $backendId) { throw 'No se encontro el contenedor backend del stack staging.' }

  $limite = (Get-Date).AddMinutes(5)
  $estado = 'starting'
  while ((Get-Date) -lt $limite) {
    $estado = (& docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' $backendId 2>$null | Select-Object -First 1).Trim()
    if ($estado -eq 'healthy') { break }
    if ($estado -eq 'unhealthy' -or $estado -eq 'exited' -or $estado -eq 'dead') { break }
    Start-Sleep -Seconds 5
  }
  if ($estado -ne 'healthy') {
    throw "El backend no quedo healthy (estado: $estado). Revise: docker compose -p $proyecto logs backend"
  }
  Write-Host '      backend healthy' -ForegroundColor Green

  Write-Host "[5/5] Smoke contra http://localhost:$backendPort (MySQL 127.0.0.1:$mysqlPort) ..." -ForegroundColor Cyan
  $pwsh = (Get-Process -Id $PID).Path
  & $pwsh -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'scripts\smoke.ps1') `
    -BaseUrl "http://localhost:$backendPort" -DbHost '127.0.0.1' -DbPort $mysqlPort
  if ($LASTEXITCODE -ne 0) {
    throw ("El smoke fallo (codigo $LASTEXITCODE). El tag $Tag NO se marco como ultimo bueno. " +
      "Si el stack es nuevo, revise en deploy/README.md la nota sobre el PLATFORM_ADMIN semilla.")
  }

  # Solo tras un despliegue verificado se actualiza el puntero de rollback.
  if (-not (Test-Path $deployDir)) { New-Item -ItemType Directory -Force -Path $deployDir | Out-Null }
  if (Test-Path $lastGood) {
    $anterior = (Get-Content $lastGood -Raw).Trim()
    if ($anterior -and $anterior -ne $Tag) {
      Set-Content -Path $previous -Value $anterior -Encoding Ascii
    }
  }
  Set-Content -Path $lastGood -Value $Tag -Encoding Ascii

  Write-Host ''
  Write-Host "Despliegue staging OK :: tag $Tag" -ForegroundColor Green
  Write-Host "  Frontend : http://localhost:$frontendPort"
  Write-Host "  Backend  : http://localhost:$backendPort  (/q/health/ready)"
  Write-Host "  MySQL    : localhost:$mysqlPort"
  Write-Host "  Ultimo bueno: $lastGood"
  if (Test-Path $previous) {
    Write-Host "  Tag anterior: $((Get-Content $previous -Raw).Trim())"
  }
}
finally {
  Pop-Location
}
