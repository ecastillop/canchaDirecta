# Estrategia de despliegue - CanchaDirecta

Documento operativo del despliegue por ambientes, del pipeline CI/CD y del
rollback. El runbook corto de staging esta en [`deploy/README.md`](../deploy/README.md).

## 1. Ambientes

| Ambiente | Proyecto Compose | Frontend | Backend | MySQL host | Imagenes |
| --- | --- | --- | --- | --- | --- |
| Desarrollo | `canchadirecta` | `8083` | `8089` | `3309` | build local `0.1.0` |
| Staging | `canchadirecta-staging` | `8093` | `8099` | `3319` | build local por tag o GHCR |
| Produccion | por definir | `443` via proxy | interno | gestionado | GHCR por version |

Cada ambiente usa su propio proyecto Compose, volumen MySQL y red `cd-net`, por
lo que pueden convivir en el mismo host sin compartir datos.

## 2. Despliegue local (desarrollo)

```powershell
docker compose -f compose.yml -f compose.mysql.yml up -d --build
.\scripts\smoke.ps1 -BaseUrl http://localhost:8089 -DbPort 3309
```

## 3. Despliegue staging

`compose.staging.yml` es un override que:

- Reemplaza las imagenes por `CD_BACKEND_IMAGE` / `CD_FRONTEND_IMAGE`.
- Publica `8099` (backend), `8093` (frontend) y `3319` (MySQL) con `!override`.
- Fija `restart: always` y apunta `APP_PUBLIC_URL` al frontend de staging.
- Hereda healthchecks, dependencias, volumen `cd-mysql-data` y red `cd-net`.

Flujo local reproducible:

```powershell
.\scripts\deploy-staging.ps1              # tag = git rev-parse --short HEAD
.\scripts\deploy-staging.ps1 -Tag v1.2.0
```

El script construye ambas imagenes, levanta el stack, espera el healthcheck del
backend, ejecuta el smoke completo y solo entonces actualiza
`deploy/.last-good-tag` (rotando el anterior a `.last-good-tag.previous`).

## 4. Pipeline CI/CD

Workflow: [`.github/workflows/cd.yml`](../.github/workflows/cd.yml).

**Disparadores:** push a `master`, push de tags `v*` y `workflow_dispatch`.

**Permisos:** `contents: read` y `packages: write`. Se usa
`GITHUB_TOKEN` para publicar en GHCR.

### Job `build-push`

1. Calcula nombres en minusculas: `ghcr.io/<owner>/<repo>-backend` y
   `ghcr.io/<owner>/<repo>-frontend`.
2. Publica con `docker/build-push-action@v6`:
   - Backend y frontend con `:<sha>` y `:latest`.
   - Si el evento es un tag `v*`, agrega `:<tag>` (por ejemplo `:v1.2.0`).
3. Usa cache de GitHub Actions (`type=gha`) separado por componente.

`latest` es solo una referencia de comodidad: los despliegues y rollbacks usan
siempre el tag inmutable (`sha` o version).

### Job `deploy`

Se ejecuta despues de `build-push`. GitHub Actions no permite usar `secrets`
dentro de un `if` a nivel de job; por eso un paso previo evalua
`STAGING_HOST` y publica `enabled`. Si no esta configurado, el despliegue se
omite con un aviso y el pipeline termina correctamente.

El despliegue usa `appleboy/ssh-action@v1` y en el servidor:

1. Hace login en GHCR con `GHCR_TOKEN`.
2. Ejecuta `docker compose -p canchadirecta-staging ... pull`.
3. Ejecuta `docker compose ... up -d --remove-orphans` con
   `CD_BACKEND_IMAGE` / `CD_FRONTEND_IMAGE` apuntando al `sha` del commit.
4. Espera el healthcheck del backend (hasta 5 minutos).
5. Hace smoke basico: `/q/health/ready`, `/api/v1/system/ping` y `/` del
   frontend. Si falla, imprime las ultimas 80 lineas del log del backend.

### Secrets requeridos

| Secret | Obligatorio | Uso |
| --- | --- | --- |
| `STAGING_HOST` | si | Host SSH de staging. Sin el no se despliega. |
| `STAGING_USER` | si | Usuario SSH. |
| `STAGING_SSH_KEY` | si | Clave privada SSH. |
| `STAGING_PORT` | no (`22`) | Puerto SSH. |
| `STAGING_PATH` | si | Ruta del checkout con compose y `.env`. |
| `GHCR_TOKEN` | si | PAT con `read:packages` para descargar imagenes privadas. |
| `STAGING_BACKEND_PORT` | no (`8099`) | Puerto publicado del backend. |
| `STAGING_FRONTEND_PORT` | no (`8093`) | Puerto publicado del frontend. |

`GITHUB_TOKEN` lo provee Actions y no se configura a mano. Si los paquetes GHCR
son publicos, `GHCR_TOKEN` puede omitirse ajustando el workflow.

## 5. Imagenes GHCR

Convencion:

```text
ghcr.io/<owner>/<repo>-backend:<sha|latest|vX.Y.Z>
ghcr.io/<owner>/<repo>-frontend:<sha|latest|vX.Y.Z>
```

Ejemplo para este repositorio:

```text
ghcr.io/ecastillop/canchadirecta-backend:<sha>
ghcr.io/ecastillop/canchadirecta-frontend:<sha>
```

En el servidor, Compose las consume mediante las variables:

```bash
export CD_BACKEND_IMAGE=ghcr.io/ecastillop/canchadirecta-backend:<sha>
export CD_FRONTEND_IMAGE=ghcr.io/ecastillop/canchadirecta-frontend:<sha>
docker compose -p canchadirecta-staging \
  -f compose.yml -f compose.mysql.yml -f compose.staging.yml up -d
```

## 6. Rollback

### Local (host con imagenes construidas)

```powershell
.\scripts\rollback.ps1                 # usa deploy/.last-good-tag.previous
.\scripts\rollback.ps1 -Tag <tag>      # tag explicito
```

Valida que las imagenes existan, levanta el stack, espera health, ejecuta smoke
y guarda evidencia en `docs/evidencias/despliegue/rollback-yyyyMMdd_HHmmss.txt`.
No reconstruye imagenes: el rollback debe ser rapido y reproducible.

### Servidor staging (imagenes GHCR)

El servidor no conserva `deploy/.last-good-tag`; use el tag anterior (sha o
version) que figura en los logs de Actions o en el historial de despliegues:

```bash
export CD_BACKEND_IMAGE=ghcr.io/ecastillop/canchadirecta-backend:<tag-anterior>
export CD_FRONTEND_IMAGE=ghcr.io/ecastillop/canchadirecta-frontend:<tag-anterior>
docker compose -p canchadirecta-staging \
  -f compose.yml -f compose.mysql.yml -f compose.staging.yml pull
docker compose -p canchadirecta-staging \
  -f compose.yml -f compose.mysql.yml -f compose.staging.yml up -d --remove-orphans
curl -fsS http://localhost:8099/q/health/ready
```

### Base de datos

El rollback de imagenes no revierte migraciones ni datos. Antes de un cambio con
migraciones, respalde el volumen/base:

```powershell
.\scripts\db-export.ps1 -Salida db\respaldo-predeploy.sql
```

## 7. Checklist previo al despliegue

- [ ] `.env` completo y sin secretos versionados.
- [ ] `.secrets/jwt-signing-key.jwk` presente.
- [ ] Tests/build del backend y frontend en verde en CI.
- [ ] Puertos `8093/8099/3319` libres en el host.
- [ ] Backup de base de datos si hay migraciones.
- [ ] Tag o commit identificado y registrado para rollback.
- [ ] Secrets de staging configurados en GitHub.
- [ ] Proxy/TLS de staging apuntando a los puertos correctos.

## 8. Evidencias

- **Deploy local:** salida de `scripts/deploy-staging.ps1` (build, `compose up`,
  health y smoke) y `deploy/.last-good-tag`.
- **Rollback:** `docs/evidencias/despliegue/rollback-yyyyMMdd_HHmmss.txt`.
- **Pipeline:** logs de los jobs `build-push` y `deploy` en GitHub Actions.
- **Smoke manual:** `.\scripts\smoke.ps1 -BaseUrl http://localhost:8099 -DbPort 3319`.

## 9. Limitaciones y riesgos

- **TLS:** staging publica HTTP directo. En produccion el TLS debe terminar en
  un proxy inverso (Traefik/Nginx/Caddy) delante de `8093` y `8099`; no hay
  certificados gestionados por este repositorio.
- **Secretos:** los secretos viven en `.env` (host) y en GitHub Secrets (CI).
  No se versionan. Falta integrarlos con un gestor dedicado (Vault, SOPS,
  Docker secrets) para produccion.
- **GHCR privado:** requiere `GHCR_TOKEN` con `read:packages` en el servidor y
  rotacion periodica del PAT.
- **Smoke del servidor:** el job SSH hace smoke basico (health, ping, frontend).
  El smoke funcional completo corre en el host con PowerShell y cliente MySQL.
- **Datos para el smoke completo:** el ultimo paso desactiva un
  `PLATFORM_ADMIN` y exige que exista otro administrador activo. En una base
  staging recien creada no hay administrador semilla, por lo que el primer smoke
  puede fallar ahi y el deploy no marca `last-good`. Vuelva a ejecutar el smoke o
  el deploy (el usuario del primer intento ya queda como admin) o cree un
  administrador semilla. El job de CD usa smoke basico y no depende de esto.
- **Migraciones:** las ejecuta el backend al arrancar; un rollback de imagen no
  revierte el esquema. Se requiere backup/restore o migraciones compatibles.
- **Un solo host staging:** no hay alta disponibilidad ni balanceo; el
  `restart: always` solo recupera el contenedor.
- **Produccion:** este documento define la estrategia, pero el workflow no
  despliega produccion automaticamente. Se recomienda aprobacion manual,
  ventana de cambio y backup previo.

## 10. Evidencias ejecutadas (2026-12-03)

- Despliegue staging real con `scripts/deploy-staging.ps1`: backend healthy y
  **smoke 153/153**.
- Rollback real con `scripts/rollback.ps1`: backend healthy y **smoke 153/153**.
  Evidencia: `docs/evidencias/despliegue/rollback-20261203_165237.txt`.
- Rollback **entre dos tags distintos** (`0.1.0` -> `c51cec3` -> `0.1.0`): health OK en
  cada paso. Evidencia: `docs/evidencias/despliegue/rollback-dos-tags-20261203.txt`.
- Stack staging detenido al final; puertos 8093/8099/3319 libres; volumen MySQL staging
  conservado.
- `.github/workflows/cd.yml` validado (YAML) con jobs `build-push` y `deploy`
  (este ultimo se activa solo si existen los secrets de staging).