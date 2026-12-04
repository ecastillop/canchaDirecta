#!/bin/sh
# Backup programado dentro del stack (servicio `backup` de compose.maintenance.yml).
# Usa mysqldump del contenedor mysql contra la red interna; no expone secretos.
set -eu

RETENTION_DAYS="${RETENTION_DIAS:-14}"
OUT_DIR="${SALIDA:-/backups}"
DB_HOST="${DB_HOST:-mysql}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:-canchadirecta}"

mkdir -p "$OUT_DIR"
TS="$(date +%Y%m%d_%H%M%S)"
FILE="$OUT_DIR/canchadirecta_$TS.sql"
TMP="$FILE.tmp"
trap 'rm -f "$TMP"' EXIT

echo "[backup] $(date -Iseconds) generando $FILE"
mysqldump \
  -h "$DB_HOST" -P "$DB_PORT" -uroot -p"${MYSQL_ROOT_PASSWORD}" \
  --single-transaction --routines --triggers --set-gtid-purged=OFF \
  --default-character-set=utf8mb4 "$DB_NAME" > "$TMP"

SIZE="$(wc -c < "$TMP" | tr -d ' ')"
if [ "$SIZE" -lt 1000 ]; then
  echo "[backup] ERROR: archivo demasiado pequeno ($SIZE bytes)" >&2
  exit 1
fi

# Publicacion atomica: el backup solo aparece con el nombre final si es valido.
mv "$TMP" "$FILE"
trap - EXIT

find "$OUT_DIR" -type f -name 'canchadirecta_*.sql' -mtime +"$RETENTION_DAYS" -delete
echo "[backup] OK $FILE ($SIZE bytes); retencion ${RETENTION_DAYS}d"
