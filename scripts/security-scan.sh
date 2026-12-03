#!/usr/bin/env bash
# Escaneos de seguridad locales de CanchaDirecta (Linux/macOS).
#
# Ejecuta, si Docker esta disponible:
#   - Trivy fs sobre el repositorio (HIGH,CRITICAL) -> docs/evidencias/seguridad/trivy.txt
#   - Gitleaks sobre el repositorio (secretos, redactados) -> docs/evidencias/seguridad/gitleaks.txt
#   - OWASP ZAP baseline contra http://host.docker.internal:8083 -> zap.html y zap.txt
#
# Los fallos de red o de descarga de imagenes se reportan y no abortan el resto
# de escaneos. Gitleaks se ejecuta con --redact para no exponer secretos.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/docs/evidencias/seguridad"
FRONTEND_URL="${FRONTEND_URL:-http://localhost:8083}"
ZAP_TARGET="${ZAP_TARGET:-http://host.docker.internal:8083}"

mkdir -p "$EVIDENCE_DIR"

echo "== CanchaDirecta - escaneos de seguridad =="
echo "Repo:       $REPO_ROOT"
echo "Evidencias: $EVIDENCE_DIR"

if ! docker info >/dev/null 2>&1; then
  echo "AVISO: Docker no esta disponible. No se ejecutan Trivy, Gitleaks ni ZAP."
  echo "Instala/inicia Docker y vuelve a ejecutar este script."
  exit 2
fi

run_scan() {
  local nombre="$1" salida="$2"
  shift 2
  echo
  echo "-> $nombre"
  if "$@" >"$salida" 2>&1; then
    echo "   OK (salida: $salida)"
  else
    local code=$?
    echo "   Finalizo con codigo $code (revisar $salida)"
  fi
}

# 1) Trivy filesystem
run_scan 'Trivy fs (HIGH,CRITICAL)' "$EVIDENCE_DIR/trivy.txt" \
  docker run --rm -v "$REPO_ROOT:/repo:ro" aquasec/trivy:latest \
  fs /repo --severity HIGH,CRITICAL --scanners vuln,secret,misconfig --no-progress

# 2) Gitleaks (secretos)
run_scan 'Gitleaks (secretos)' "$EVIDENCE_DIR/gitleaks.txt" \
  docker run --rm -v "$REPO_ROOT:/repo:ro" zricethezav/gitleaks:latest \
  detect --source /repo --config /repo/.gitleaks.toml --verbose --redact --no-banner

# 2b) Gitleaks sobre el arbol de trabajo (incluye archivos aun no commiteados)
run_scan 'Gitleaks (arbol de trabajo)' "$EVIDENCE_DIR/gitleaks-worktree.txt" \
  docker run --rm -v "$REPO_ROOT:/repo:ro" zricethezav/gitleaks:latest \
  detect --source /repo --config /repo/.gitleaks.toml --no-git --verbose --redact --no-banner

# 3) OWASP ZAP baseline (requiere frontend levantado)
frontend_up=false
if command -v curl >/dev/null 2>&1; then
  if curl -fsS -o /dev/null --max-time 5 "$FRONTEND_URL"; then
    frontend_up=true
  fi
elif command -v wget >/dev/null 2>&1; then
  if wget -q -O /dev/null --timeout=5 "$FRONTEND_URL"; then
    frontend_up=true
  fi
fi

if [ "$frontend_up" != true ]; then
  msg="AVISO: $FRONTEND_URL no responde. ZAP baseline omitido. Levanta el frontend (p. ej. docker compose up -d frontend)."
  echo
  echo "$msg"
  echo "$msg" >"$EVIDENCE_DIR/zap.txt"
else
  run_scan "OWASP ZAP baseline ($ZAP_TARGET)" "$EVIDENCE_DIR/zap.txt" \
    docker run --rm --add-host=host.docker.internal:host-gateway \
    -v "$EVIDENCE_DIR:/zap/wrk/:rw" zaproxy/zap-stable:latest \
    zap-baseline.py -t "$ZAP_TARGET" -r zap.html -w zap.md -J zap.json -I
fi

echo
echo "== Fin. Revisa las evidencias en: $EVIDENCE_DIR =="
