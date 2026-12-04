<#
.SYNOPSIS
  Ensayo de restauracion (restore drill) de un backup de CanchaDirecta.

.DESCRIPTION
  Toma el backup mas reciente de `db\backups` (o el indicado con -Backup), crea una base
  temporal `canchadirecta_restore_test`, restaura el volcado en ella y verifica los conteos
  de `usuario`, `reserva` y `cancha`.

  NO toca la base real `canchadirecta`: solo lee sus conteos como referencia. Al terminar
  (incluso si falla) elimina la base temporal y escribe evidencia en
  `docs\evidencias\mantenimiento\restore-drill-yyyyMMdd_HHmmss.txt`.

.PARAMETER Backup
  Ruta del archivo .sql a probar. Si se omite, se usa el mas reciente de `db\backups`.

.EXAMPLE
  .\scripts\backup-restore-drill.ps1
  .\scripts\backup-restore-drill.ps1 -Backup db\backups\canchadirecta_20261203_020000.sql
#>
param(
  [string]$Backup = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$Contenedor = 'canchadirecta-mysql-1'
$tempDb = 'canchadirecta_restore_test'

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
$realDb = if ($map.ContainsKey('DB_NAME') -and $map['DB_NAME']) { $map['DB_NAME'] } else { 'canchadirecta' }

if ($realDb -eq $tempDb) { throw 'Configuracion insegura: la base temporal coincide con la base real.' }
if ($tempDb -notmatch '^[A-Za-z0-9_]+$') { throw "Nombre de base temporal invalido: $tempDb" }

# ------------------------------------------------------------- localizar backup
if (-not $Backup) {
  $dirBackups = Join-Path $root 'db\backups'
  if (-not (Test-Path $dirBackups)) { throw "No existe la carpeta de backups: $dirBackups" }
  $ultimo = Get-ChildItem -Path $dirBackups -File -Filter 'canchadirecta_*.sql' |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $ultimo) { throw "No hay backups en $dirBackups" }
  $Backup = $ultimo.FullName
}
elseif (-not [System.IO.Path]::IsPathRooted($Backup)) {
  $Backup = Join-Path $root $Backup
}

if (-not (Test-Path $Backup)) { throw "No existe el backup: $Backup" }
$item = Get-Item $Backup
if ($item.Length -le 0) { throw "El backup esta vacio: $Backup" }

function Invoke-MySql([string]$Sql) {
  # MYSQL_PWD evita el aviso de "password en la linea de comandos"; stderr se
  # redirige a un archivo para no disparar NativeCommandError en PowerShell 5.1.
  $err = Join-Path ([System.IO.Path]::GetTempPath()) ("cd_mysql_" + [guid]::NewGuid().ToString('N') + '.err')
  try {
    $comando = "docker exec $Contenedor sh -c `"MYSQL_PWD=`$MYSQL_ROOT_PASSWORD mysql -uroot -N -B -e '$Sql'`" 2> `"$err`""
    $salida = cmd /c $comando
    $codigo = $LASTEXITCODE
    if ($codigo -ne 0) {
      $detalle = if (Test-Path $err) { Get-Content $err -Raw -ErrorAction SilentlyContinue } else { '' }
      throw "MySQL fallo al ejecutar: $Sql. $detalle"
    }
    return @($salida)
  }
  finally {
    if (Test-Path $err) { Remove-Item $err -Force -ErrorAction SilentlyContinue }
  }
}

function Get-Conteos([string]$Base) {
  $filas = Invoke-MySql "SELECT COUNT(*) FROM $Base.usuario; SELECT COUNT(*) FROM $Base.reserva; SELECT COUNT(*) FROM $Base.cancha;"
  return [pscustomobject]@{
    usuario = [int]($filas[0].ToString().Trim())
    reserva = [int]($filas[1].ToString().Trim())
    cancha  = [int]($filas[2].ToString().Trim())
  }
}

Write-Host "Backup : $($item.FullName) ($([math]::Round($item.Length / 1KB, 1)) KB)" -ForegroundColor Cyan
Write-Host "Destino: $tempDb (la base real '$realDb' solo se lee)" -ForegroundColor Cyan

$antes = Get-Conteos $realDb
$errFile = Join-Path ([System.IO.Path]::GetTempPath()) "cd_restore_$([datetime]::Now.ToString('yyyyMMdd_HHmmss')).err"
$tempCreada = $false

try {
  Invoke-MySql "DROP DATABASE IF EXISTS $tempDb; CREATE DATABASE $tempDb CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;" | Out-Null
  $tempCreada = $true

  Write-Host 'Restaurando backup en la base temporal ...'
  # `<` lo interpreta cmd y entrega el archivo por stdin a `mysql` dentro del contenedor.
  $comando = "docker exec -i $Contenedor sh -c `"mysql -uroot -p`$MYSQL_ROOT_PASSWORD --default-character-set=utf8mb4 $tempDb`" < `"$($item.FullName)`" 2> `"$errFile`""
  cmd /c $comando
  $codigo = $LASTEXITCODE
  $errTexto = if (Test-Path $errFile) { Get-Content $errFile -Raw -ErrorAction SilentlyContinue } else { '' }
  if ($codigo -ne 0) { throw "La restauracion fallo con codigo $codigo. $errTexto" }

  $temp = Get-Conteos $tempDb
  $despues = Get-Conteos $realDb

  $carpetaEvidencia = Join-Path $root 'docs\evidencias\mantenimiento'
  if (-not (Test-Path $carpetaEvidencia)) { New-Item -ItemType Directory -Force -Path $carpetaEvidencia | Out-Null }
  $evidencia = Join-Path $carpetaEvidencia ("restore-drill_" + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.txt')

  $lineas = @(
    'CanchaDirecta - Evidencia de restore drill',
    '==========================================',
    "Fecha                : $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
    "Contenedor MySQL     : $Contenedor",
    "Backup probado       : $($item.FullName)",
    "Tamano backup        : $($item.Length) bytes",
    "Fecha backup         : $($item.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'))",
    "Base temporal        : $tempDb (creada y eliminada en este ensayo)",
    "Base real            : $realDb (solo lectura de conteos)",
    '',
    'Conteos restaurados en la base temporal:',
    "  usuario : $($temp.usuario)",
    "  reserva : $($temp.reserva)",
    "  cancha  : $($temp.cancha)",
    '',
    'Conteos de la base real antes del ensayo:',
    "  usuario : $($antes.usuario)",
    "  reserva : $($antes.reserva)",
    "  cancha  : $($antes.cancha)",
    '',
    'Conteos de la base real despues del ensayo:',
    "  usuario : $($despues.usuario)",
    "  reserva : $($despues.reserva)",
    "  cancha  : $($despues.cancha)",
    '',
    "Base real sin cambios : $($antes.usuario -eq $despues.usuario -and $antes.reserva -eq $despues.reserva -and $antes.cancha -eq $despues.cancha)",
    'Resultado             : OK - restauracion y verificacion completadas',
    ''
  )
  $utf8SinBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($evidencia, ($lineas -join "`r`n"), $utf8SinBom)

  Write-Host ''
  Write-Host 'Restore drill OK.' -ForegroundColor Green
  Write-Host "  usuario : $($temp.usuario)"
  Write-Host "  reserva : $($temp.reserva)"
  Write-Host "  cancha  : $($temp.cancha)"
  Write-Host "  Evidencia: $evidencia"
}
finally {
  if ($tempCreada) {
    try {
      Invoke-MySql "DROP DATABASE IF EXISTS $tempDb;" | Out-Null
      Write-Host "Base temporal '$tempDb' eliminada." -ForegroundColor Gray
    }
    catch {
      Write-Warning "No se pudo eliminar la base temporal '$tempDb': $($_.Exception.Message)"
    }
  }
  if (Test-Path $errFile) { Remove-Item $errFile -Force -ErrorAction SilentlyContinue }
}
