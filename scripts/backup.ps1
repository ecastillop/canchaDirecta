<#
.SYNOPSIS
  Genera un backup logico de la base de datos de CanchaDirecta y aplica retencion.

.DESCRIPTION
  Ejecuta `mysqldump` DENTRO del contenedor MySQL (`canchadirecta-mysql-1`), de modo que
  la contrasena root nunca se escribe en la linea de comandos del host: el contenedor la
  expande desde su propia variable de entorno `MYSQL_ROOT_PASSWORD`.

  La salida se redirige con `cmd /c` para conservar los bytes UTF-8 tal cual los emite
  mysqldump (sin pasar por la consola de PowerShell, que puede reinterpretar acentos).

  Los archivos se nombran `canchadirecta_yyyyMMdd_HHmmss.sql`. Despues de crear el backup
  se eliminan los `.sql` mas antiguos que `-RetentionDias`.

.PARAMETER RetentionDias
  Dias de retencion. Backups con mas antiguedad se eliminan. Por defecto 14.

.PARAMETER Salida
  Carpeta de destino. Relativa a la raiz del proyecto. Por defecto `db\backups`.

.EXAMPLE
  .\scripts\backup.ps1
  .\scripts\backup.ps1 -RetentionDias 30
  .\scripts\backup.ps1 -Salida D:\respaldos\canchadirecta
#>
param(
  [int]$RetentionDias = 14,
  [string]$Salida = "db\backups"
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

# ---------------------------------------------------------------- entorno .env
$map = @{}
$archivoEnv = Join-Path $root '.env'
if (Test-Path $archivoEnv) {
  Get-Content $archivoEnv | ForEach-Object {
    $linea = $_.Trim()
    if ($linea -and -not $linea.StartsWith('#') -and $linea.Contains('=')) {
      $corte = $linea.IndexOf('=')
      $clave = $linea.Substring(0, $corte).Trim()
      $valor = $linea.Substring($corte + 1).Trim().Trim('"')
      if ($valor) { $map[$clave] = $valor }
    }
  }
}
function Resolver([string]$Nombre, [string]$Default) {
  if ($map.ContainsKey($Nombre) -and $map[$Nombre]) { return $map[$Nombre] }
  $v = [Environment]::GetEnvironmentVariable($Nombre)
  if ($v) { return $v }
  return $Default
}

$Contenedor = 'canchadirecta-mysql-1'
$dbName = Resolver 'DB_NAME' 'canchadirecta'

if ($RetentionDias -lt 1) { throw 'RetentionDias debe ser mayor o igual a 1.' }
if ($dbName -notmatch '^[A-Za-z0-9_]+$') { throw "Nombre de base invalido: $dbName" }

if (-not [System.IO.Path]::IsPathRooted($Salida)) { $Salida = Join-Path $root $Salida }
if (-not (Test-Path $Salida)) { New-Item -ItemType Directory -Force -Path $Salida | Out-Null }

$marca = Get-Date -Format 'yyyyMMdd_HHmmss'
$archivo = Join-Path $Salida "canchadirecta_$marca.sql"
$errFile = Join-Path ([System.IO.Path]::GetTempPath()) "cd_backup_$marca.err"

try {
  Write-Host "Generando backup de '$dbName' en $archivo ..." -ForegroundColor Cyan

  # El host solo ve el literal $MYSQL_ROOT_PASSWORD; el valor real lo expande el
  # shell del contenedor. `cmd /c` conserva los bytes de stdout sin recodificar.
  $comando = "docker exec $Contenedor sh -c `"exec mysqldump -uroot -p`$MYSQL_ROOT_PASSWORD --single-transaction --routines --triggers --set-gtid-purged=OFF --default-character-set=utf8mb4 $dbName`" > `"$archivo`" 2> `"$errFile`""
  cmd /c $comando
  $codigo = $LASTEXITCODE

  $errorTexto = ''
  if (Test-Path $errFile) { $errorTexto = (Get-Content $errFile -Raw -ErrorAction SilentlyContinue) }

  if ($codigo -ne 0) {
    if (Test-Path $archivo) { Remove-Item $archivo -Force }
    throw "mysqldump/docker termino con codigo $codigo. $errorTexto"
  }

  if (-not (Test-Path $archivo)) {
    throw "No se genero el archivo de backup: $archivo. $errorTexto"
  }
  $item = Get-Item $archivo
  if ($item.Length -le 1000) {
    Remove-Item $archivo -Force
    throw "El backup quedo vacio o incompleto ($($item.Length) bytes): $archivo. $errorTexto"
  }

  # -------------------------------------------------------------- retencion
  $limite = (Get-Date).AddDays(-$RetentionDias)
  $antiguos = @(Get-ChildItem -Path $Salida -File -Filter 'canchadirecta_*.sql' |
      Where-Object { $_.LastWriteTime -lt $limite })
  foreach ($viejo in $antiguos) {
    Remove-Item $viejo.FullName -Force
  }

  $conservados = @(Get-ChildItem -Path $Salida -File -Filter 'canchadirecta_*.sql').Count
  $tamanoKB = [math]::Round($item.Length / 1KB, 1)

  Write-Host ''
  Write-Host 'Backup completado.' -ForegroundColor Green
  Write-Host "  Archivo     : $($item.FullName)"
  Write-Host "  Tamano      : $tamanoKB KB ($($item.Length) bytes)"
  Write-Host "  Conservados : $conservados"
  Write-Host "  Eliminados  : $($antiguos.Count) (retencion ${RetentionDias} dias)"
}
finally {
  if (Test-Path $errFile) { Remove-Item $errFile -Force -ErrorAction SilentlyContinue }
}
