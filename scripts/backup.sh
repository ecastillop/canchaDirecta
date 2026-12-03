#!/usr/bin/env bash
# ============================================================================
# CanchaDirecta - backup logico de MySQL para Linux/cron
#
# Uso:
#   ./scripts/backup.sh
#   RETENTION_DIAS=30 ./scripts/backup.sh
#   SALIDA=/var/backups/canchadirecta ./scripts/backup.sh
#
# La contrasena root NUNCA se escribe en la linea de comandos del host: se
# referencia como $MYSQL_ROOT_PASSWORD y la expande el shell del contenedor.
# ============================================================================
set -euo pipefail

RETENTION_DIAS="${RETENTION_DIAS:-14}"
CONTENEDOR="${CONTENEDOR:-canchadirecta-mysql-1}"
DB_NAME="${DB_NAME:-canchadirecta}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SALIDA="${SALIDA:-$ROOT/db/backups}"

if ! [[ "$RETENTION_DIAS" =~ ^[0-9]+$ ]] || [ "$RETENTION_DIAS" -lt 1 ]; then
  echo "ERROR: RETENTION_DIAS debe ser un entero >= 1 (recibido: $RETENTION_DIAS)" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: docker no esta disponible en el PATH." >&2
  exit 1
fi

mkdir -p "$SALIDA"

MARCA="$(date +%Y%m%d_%H%M%S)"
ARCHIVO="$SALIDA/canchadirecta_${MARCA}.sql"
ERR="$(mktemp)"
trap 'rm -f "$ERR"' EXIT

echo "Generando backup de '$DB_NAME' en $ARCHIVO ..."

if ! docker exec "$CONTENEDOR" sh -c \
  "exec mysqldump -uroot -p\"\$MYSQL_ROOT_PASSWORD\" --single-transaction --routines --triggers --set-gtid-purged=OFF --default-character-set=utf8mb4 $DB_NAME" \
  > "$ARCHIVO" 2> "$ERR"; then
  rm -f "$ARCHIVO"
  echo "ERROR: mysqldump/docker fallo:" >&2
  cat "$ERR" >&2
  exit 1
fi

if [ ! -s "$ARCHIVO" ]; then
  rm -f "$ARCHIVO"
  echo "ERROR: el backup quedo vacio: $ARCHIVO" >&2
  exit 1
fi

BYTES="$(wc -c < "$ARCHIVO" | tr -d '[:space:]')"
if [ "$BYTES" -le 1000 ]; then
  rm -f "$ARCHIVO"
  echo "ERROR: el backup es demasiado pequeno ($BYTES bytes): $ARCHIVO" >&2
  exit 1
fi

ELIMINADOS="$(find "$SALIDA" -maxdepth 1 -type f -name 'canchadirecta_*.sql' -mtime +"$RETENTION_DIAS" -print -delete | wc -l | tr -d '[:space:]')"
CONSERVADOS="$(find "$SALIDA" -maxdepth 1 -type f -name 'canchadirecta_*.sql' | wc -l | tr -d '[:space:]')"

echo "Backup completado."
echo "  Archivo     : $ARCHIVO"
echo "  Tamano      : $BYTES bytes"
echo "  Conservados : $CONSERVADOS"
echo "  Eliminados  : $ELIMINADOS (retencion ${RETENTION_DIAS} dias)"
