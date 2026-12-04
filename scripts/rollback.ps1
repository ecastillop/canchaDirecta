<#
.SYNOPSIS
  Revierte el stack de staging a un tag previamente desplegado.

.DESCRIPTION
  Levanta de nuevo el stack `canchadirecta-staging` usando las imagenes del tag
  indicado, espera el healthcheck del backend, ejecuta el smoke y guarda la
  evidencia completa en docs/evidencias/despliegue/rollback-yyyyMMdd_HHmmss.txt.

  Si no se indica -Tag, usa deploy/.last-good-tag.previous (el tag que estaba
  desplegado antes del ultimo deploy verificado). Las imagenes deben existir en
  el host: rollback no reconstruye, solo reutiliza lo ya publicado/construido.

.PARAMETER Tag
  Tag al que se quiere volver. Si se omite se lee del archivo de tag anterior.

.EXAMPLE
  .\scripts\rollback.ps1

.EXAMPLE
  .\scripts\rollback.ps1 -Tag c51cec3
#>
[CmdletBinding()]
param(
  [string]$Tag = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$proyecto = 'canchadirecta-staging'
$envFile = Join-Path $root '.env'
$deployDir = Join-Path $root 'deploy'
$lastGood = Join-Path $deployDir '.last-good-tag'
$previous = "$lastGood.previous"
$evidencias = Join-Path $root 'docs\evidencias\despliegue'

# Puertos de staging (los mismos defaults de compose.staging.yml).
$backendPort = if ($env:STAGING_BACKEND_PORT) { [int]$env:STAGING_BACKEND_PORT } else { 8099 }
$frontendPort = if ($env:STAGING_FRONTEND_PORT) { [int]$env:STAGING_FRONTEND_PORT } else { 8093 }
$mysqlPort = if ($env:STAGING_MYSQL_PORT) { [int]$env:STAGING_MYSQL_PORT } else { 3319 }

$script:lineas = New-Object System.Collections.Generic.List[string]
function Escribir([string]$texto, [string]$color = 'Gray') {
  Write-Host $texto -ForegroundColor $color
  $script:lineas.Add($texto)
}

# En PowerShell 5.1, redirigir stderr de un comando nativo con
# $ErrorActionPreference='Stop' lanza NativeCommandError. Para capturar la
# salida sin abortar se baja la preferencia solo durante la captura.
function Invoke-Capturado([scriptblock]$Accion) {
  $previo = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $script:captura = @(& $Accion 2>&1)
    $script:capturaCodigo = $LASTEXITCODE
  }
  finally {
    $ErrorActionPreference = $previo
  }
}

if (-not $Tag) {
  if (Test-Path $previous) {
    $Tag = (Get-Content $previous -Raw).Trim()
  }
  if (-not $Tag) {
    throw 'No hay tag anterior en deploy/.last-good-tag.previous. Indique el destino con -Tag.'
  }
}
if ($Tag -notmatch '^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$') {
  throw "Tag invalido para Docker: '$Tag'."
}

if (-not (Test-Path $envFile)) { throw "Falta $envFile con las variables de base de datos/servicios." }
if (-not (Test-Path $evidencias)) { New-Item -ItemType Directory -Force -Path $evidencias | Out-Null }
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$evidencia = Join-Path $evidencias "rollback-$stamp.txt"
$composeArgs = @(
  'compose', '--env-file', $envFile, '-p', $proyecto,
  '-f', 'compose.yml', '-f', 'compose.mysql.yml', '-f', 'compose.staging.yml'
)
$pwsh = (Get-Process -Id $PID).Path
$ok = $false

Push-Location $root
try {
  Escribir "== Rollback staging :: tag $Tag ==" Cyan
  Escribir ("Fecha            : {0}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
  Escribir ("Proyecto         : {0}" -f $proyecto)
  Escribir ("Tag destino      : {0}" -f $Tag)
  Escribir ("Tag anterior file: {0}" -f $(if (Test-Path $previous) { (Get-Content $previous -Raw).Trim() } else { '(no existe)' }))

  foreach ($imagen in @("canchadirecta/backend:$Tag", "canchadirecta/frontend:$Tag")) {
    Invoke-Capturado { & docker image inspect $imagen }
    if ($script:capturaCodigo -ne 0) {
      throw "No existe la imagen $imagen en este host. No se reconstruye en rollback."
    }
    Invoke-Capturado { & docker image inspect --format '{{.Id}}' $imagen }
    $id = if ($script:captura.Count -gt 0) { "$($script:captura[0])".Trim() } else { '(desconocido)' }
    Escribir ("Imagen           : {0} ({1})" -f $imagen, $id)
  }

  $env:CD_BACKEND_IMAGE = "canchadirecta/backend:$Tag"
  $env:CD_FRONTEND_IMAGE = "canchadirecta/frontend:$Tag"

  Escribir ''
  Escribir 'Levantando stack staging con el tag indicado...'
  Invoke-Capturado { & docker @composeArgs up -d --remove-orphans }
  foreach ($linea in $script:captura) { Escribir ("  {0}" -f $linea) }
  if ($script:capturaCodigo -ne 0) { throw "docker compose up termino con codigo $script:capturaCodigo" }

  Invoke-Capturado { & docker @composeArgs ps -q backend }
  $backendId = if ($script:captura.Count -gt 0) { "$($script:captura[0])".Trim() } else { '' }
  if (-not $backendId) { throw 'No se encontro el contenedor backend del stack staging.' }

  Escribir ''
  Escribir 'Esperando healthcheck del backend...'
  $limite = (Get-Date).AddMinutes(5)
  $estado = 'starting'
  while ((Get-Date) -lt $limite) {
    Invoke-Capturado { & docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' $backendId }
    $estado = if ($script:captura.Count -gt 0) { "$($script:captura[0])".Trim() } else { 'unknown' }
    if ($estado -eq 'healthy') { break }
    if ($estado -eq 'unhealthy' -or $estado -eq 'exited' -or $estado -eq 'dead') { break }
    Start-Sleep -Seconds 5
  }
  Escribir ("Backend          : {0}" -f $estado) $(if ($estado -eq 'healthy') { 'Green' } else { 'Red' })
  if ($estado -ne 'healthy') { throw "El backend no quedo healthy (estado: $estado)" }

  Escribir ''
  Escribir 'Estado del stack:'
  Invoke-Capturado { & docker @composeArgs ps }
  foreach ($linea in $script:captura) { Escribir ("  {0}" -f $linea) }

  Escribir ''
  Escribir ("Smoke contra http://localhost:{0} (MySQL 127.0.0.1:{1}) ..." -f $backendPort, $mysqlPort)
  Invoke-Capturado {
    & $pwsh -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'scripts\smoke.ps1') `
      -BaseUrl "http://localhost:$backendPort" -DbHost '127.0.0.1' -DbPort $mysqlPort
  }
  $codigoSmoke = $script:capturaCodigo
  foreach ($linea in $script:captura) { Escribir ("  {0}" -f $linea) }
  if ($codigoSmoke -ne 0) { throw "El smoke fallo (codigo $codigoSmoke)" }

  # Rollback verificado: el tag destino pasa a ser el ultimo bueno.
  $actual = if (Test-Path $lastGood) { (Get-Content $lastGood -Raw).Trim() } else { '' }
  if ($actual -and $actual -ne $Tag) {
    Set-Content -Path $previous -Value $actual -Encoding Ascii
  }
  Set-Content -Path $lastGood -Value $Tag -Encoding Ascii

  Escribir ''
  Escribir ("Rollback OK :: tag {0}" -f $Tag) Green
  Escribir ("  Frontend : http://localhost:{0}" -f $frontendPort)
  Escribir ("  Backend  : http://localhost:{0}  (/q/health/ready)" -f $backendPort)
  Escribir ("  MySQL    : localhost:{0}" -f $mysqlPort)
  $ok = $true
}
catch {
  Escribir ''
  Escribir ("ERROR: {0}" -f $_.Exception.Message) Red
}
finally {
  Escribir ''
  Escribir ("RESULTADO: {0}" -f $(if ($ok) { 'OK' } else { 'FALLO' })) $(if ($ok) { 'Green' } else { 'Red' })
  try {
    [System.IO.File]::WriteAllLines($evidencia, $script:lineas.ToArray(),
      (New-Object System.Text.UTF8Encoding($false)))
    Write-Host ("Evidencia: {0}" -f $evidencia) -ForegroundColor Cyan
  }
  catch {
    Write-Host ("No se pudo escribir la evidencia {0}: {1}" -f $evidencia, $_.Exception.Message) -ForegroundColor Red
  }
  Pop-Location
}

if (-not $ok) { exit 1 }
