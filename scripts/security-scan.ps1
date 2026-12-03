<#
.SYNOPSIS
  Escaneos de seguridad locales de CanchaDirecta (Windows/PowerShell).

.DESCRIPTION
  Ejecuta, si Docker esta disponible:
    - Trivy fs sobre el repositorio (HIGH,CRITICAL) -> docs/evidencias/seguridad/trivy.txt
    - Gitleaks sobre el repositorio (secretos, redactados) -> docs/evidencias/seguridad/gitleaks.txt
    - OWASP ZAP baseline contra http://host.docker.internal:8083 -> zap.html y zap.txt

  Los fallos de red o de descarga de imagenes se reportan y no abortan el resto
  de escaneos. No imprime valores de secretos (Gitleaks se ejecuta con --redact).

.EXAMPLE
  ./scripts/security-scan.ps1
  ./scripts/security-scan.ps1 -FrontendUrl http://localhost:8083
#>
[CmdletBinding()]
param(
  [string]$FrontendUrl = 'http://localhost:8083',
  [string]$ZapTarget = 'http://host.docker.internal:8083'
)

$ErrorActionPreference = 'Continue'

$RepoRoot   = Split-Path -Parent $PSScriptRoot
$EvidenceDir = Join-Path $RepoRoot 'docs/evidencias/seguridad'
New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null

Write-Host "== CanchaDirecta - escaneos de seguridad =="
Write-Host "Repo:     $RepoRoot"
Write-Host "Evidencias: $EvidenceDir"

function Test-Docker {
  try {
    docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
    return ($LASTEXITCODE -eq 0)
  } catch {
    return $false
  }
}

function Invoke-Scan {
  param(
    [string]$Nombre,
    [string]$Salida,
    [scriptblock]$Accion
  )
  Write-Host ""
  Write-Host "-> $Nombre"
  try {
    & $Accion 2>&1 | Out-File -FilePath $Salida -Encoding utf8
    $code = $LASTEXITCODE
    if ($null -eq $code) { $code = 0 }
    if ($code -eq 0) {
      Write-Host "   OK (salida: $Salida)"
    } else {
      Write-Host "   Finalizo con codigo $code (revisar $Salida)"
    }
  } catch {
    "ERROR: $($_.Exception.Message)" | Out-File -FilePath $Salida -Encoding utf8
    Write-Host "   ERROR: $($_.Exception.Message)"
  }
}

if (-not (Test-Docker)) {
  Write-Host "AVISO: Docker no esta disponible. No se ejecutan Trivy, Gitleaks ni ZAP."
  Write-Host "Instala/inicia Docker Desktop y vuelve a ejecutar este script."
  exit 2
}

# 1) Trivy filesystem
Invoke-Scan -Nombre 'Trivy fs (HIGH,CRITICAL)' `
  -Salida (Join-Path $EvidenceDir 'trivy.txt') `
  -Accion {
    docker run --rm -v "${RepoRoot}:/repo:ro" aquasec/trivy:latest `
      fs /repo --severity HIGH,CRITICAL --scanners vuln,secret,misconfig --no-progress
  }

# 2) Gitleaks (secretos)
Invoke-Scan -Nombre 'Gitleaks (secretos)' `
  -Salida (Join-Path $EvidenceDir 'gitleaks.txt') `
  -Accion {
    docker run --rm -v "${RepoRoot}:/repo:ro" zricethezav/gitleaks:latest `
      detect --source /repo --config /repo/.gitleaks.toml --verbose --redact --no-banner
  }

# 2b) Gitleaks sobre el arbol de trabajo (incluye archivos aun no commiteados)
Invoke-Scan -Nombre 'Gitleaks (arbol de trabajo)' `
  -Salida (Join-Path $EvidenceDir 'gitleaks-worktree.txt') `
  -Accion {
    docker run --rm -v "${RepoRoot}:/repo:ro" zricethezav/gitleaks:latest `
      detect --source /repo --config /repo/.gitleaks.toml --no-git --verbose --redact --no-banner
  }

# 3) OWASP ZAP baseline (requiere frontend levantado)
$frontendUp = $false
try {
  $resp = Invoke-WebRequest -Uri $FrontendUrl -UseBasicParsing -TimeoutSec 5
  $frontendUp = ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500)
} catch {
  $frontendUp = $false
}

if (-not $frontendUp) {
  $msg = "AVISO: $FrontendUrl no responde. ZAP baseline omitido. Levanta el frontend (p. ej. docker compose up -d frontend)."
  Write-Host ""
  Write-Host $msg
  $msg | Out-File -FilePath (Join-Path $EvidenceDir 'zap.txt') -Encoding utf8
} else {
  Invoke-Scan -Nombre "OWASP ZAP baseline ($ZapTarget)" `
    -Salida (Join-Path $EvidenceDir 'zap.txt') `
    -Accion {
      docker run --rm --add-host=host.docker.internal:host-gateway `
        -v "${EvidenceDir}:/zap/wrk/:rw" zaproxy/zap-stable:latest `
        zap-baseline.py -t $ZapTarget -r zap.html -w zap.md -J zap.json -I
    }
}

Write-Host ""
Write-Host "== Fin. Revisa las evidencias en: $EvidenceDir =="
