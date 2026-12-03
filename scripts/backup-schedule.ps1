<#
.SYNOPSIS
  Registra (o actualiza) el backup diario de CanchaDirecta en el Programador de tareas
  de Windows y muestra el cron equivalente para Linux.

.DESCRIPTION
  Crea la tarea `CanchaDirecta-Backup`, que ejecuta `scripts\backup.ps1` todos los dias a
  la hora indicada. Intenta crearla con el nivel mas alto (`RunLevel Highest`); si el
  usuario no tiene permisos de administrador, informa y prueba sin elevacion.

.PARAMETER Hora
  Hora diaria local en formato HH:mm (24 h). Por defecto `02:00`.

.PARAMETER RetentionDias
  Dias de retencion que se pasan a `backup.ps1`. Por defecto 14.

.EXAMPLE
  .\scripts\backup-schedule.ps1
  .\scripts\backup-schedule.ps1 -Hora 03:30 -RetentionDias 30
#>
param(
  [string]$Hora = "02:00",
  [int]$RetentionDias = 14
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backup = Join-Path $PSScriptRoot 'backup.ps1'
$nombreTarea = 'CanchaDirecta-Backup'

if (-not (Test-Path $backup)) { throw "No existe $backup" }

$horaDt = [datetime]::MinValue
if (-not [datetime]::TryParseExact($Hora, 'HH:mm',
      [System.Globalization.CultureInfo]::InvariantCulture,
      [System.Globalization.DateTimeStyles]::None, [ref]$horaDt)) {
  throw "Hora invalida: '$Hora'. Usa formato HH:mm, por ejemplo 02:00."
}
$horaNormal = $horaDt.ToString('HH:mm')

$argumento = "-NoProfile -ExecutionPolicy Bypass -File `"$backup`" -RetentionDias $RetentionDias"
$accion = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argumento
$disparador = New-ScheduledTaskTrigger -Daily -At $horaNormal

$usuario = if ($env:USERDOMAIN) { "$env:USERDOMAIN\$env:USERNAME" } else { $env:USERNAME }
$instalada = $false

try {
  $principal = New-ScheduledTaskPrincipal -UserId $usuario -LogonType Interactive -RunLevel Highest
  Register-ScheduledTask -TaskName $nombreTarea -Action $accion -Trigger $disparador `
    -Principal $principal -Description 'Backup diario de la base de datos CanchaDirecta' -Force | Out-Null
  $instalada = $true
}
catch {
  Write-Warning "No se pudo registrar con RunLevel Highest: $($_.Exception.Message)"
  Write-Warning 'Se intentara registrar la tarea sin elevacion (nivel normal).'
  try {
    Register-ScheduledTask -TaskName $nombreTarea -Action $accion -Trigger $disparador `
      -Description 'Backup diario de la base de datos CanchaDirecta' -Force | Out-Null
    $instalada = $true
    Write-Warning 'Tarea registrada sin privilegios elevados. Para RunLevel Highest, ejecuta este script en una consola de administrador.'
  }
  catch {
    Write-Warning 'No se pudo registrar la tarea. Se requieren permisos de administrador para crear tareas programadas.'
    throw
  }
}

if ($instalada) {
  $info = Get-ScheduledTask -TaskName $nombreTarea
  Write-Host ''
  Write-Host 'Tarea programada registrada.' -ForegroundColor Green
  Write-Host "  Nombre : $($info.TaskName)"
  Write-Host "  Estado : $($info.State)"
  Write-Host "  Ejecuta: powershell.exe $argumento"
  Write-Host "  Horario: todos los dias a las $horaNormal"
}

# --------------------------------------------------------------- cron Linux
$minuto = $horaDt.Minute
$hora24 = $horaDt.Hour
$scriptLinux = ($root + '/scripts/backup.sh').Replace('\', '/')
$logLinux = ($root + '/db/backups/backup.log').Replace('\', '/')
Write-Host ''
Write-Host 'Cron equivalente en Linux (ejecutar con `crontab -e`):' -ForegroundColor Cyan
Write-Host "  $minuto $hora24 * * * `"$scriptLinux`" >> `"$logLinux`" 2>&1"
Write-Host '  # Ajusta la ruta a la ubicacion real del proyecto en el servidor Linux.' -ForegroundColor Gray
