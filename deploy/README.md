# Runbook de despliegue - CanchaDirecta

Este directorio contiene el estado local del despliegue staging. El runbook
completo (ambientes, pipeline y limitaciones) esta en
[`docs/DESPLIEGUE.md`](../docs/DESPLIEGUE.md).

## Archivos

| Archivo | Uso |
| --- | --- |
| `deploy/.last-good-tag` | Ultimo tag desplegado y verificado con smoke. |
| `deploy/.last-good-tag.previous` | Tag anterior, usado por `rollback.ps1` por defecto. |
| `scripts/deploy-staging.ps1` | Construye, levanta y verifica staging. |
| `scripts/rollback.ps1` | Vuelve a un tag previo y guarda evidencia. |
| `compose.staging.yml` | Override de staging (puertos, imagenes y `restart: always`). |

Ambos archivos de tag son estado local: no se versionan en git.

## Prerequisitos

- Docker Engine/Desktop con Docker Compose v2.24 o superior (se usa `!override`).
- PowerShell 5.1 o superior y `git` en el `PATH`.
- `.env` en la raiz con las variables que ya exige el stack (ver tabla).
- `.secrets/jwt-signing-key.jwk` generado con `scripts/jwt-key-bootstrap.ps1`.
- Cliente `mysql` en el host solo para que el smoke ejecute los pasos de
  calificaciones y moderacion; sin el, el smoke los omite con aviso.
- Al menos un `PLATFORM_ADMIN` activo distinto del usuario del humo. El ultimo
  paso del smoke desactiva una cuenta administradora y falla si es la unica.
  En un volumen MySQL nuevo no hay administrador semilla: el primer smoke puede
  fallar en ese paso. Vuelva a ejecutarlo (el usuario del primer intento ya
  quedo como admin) o cree un administrador semilla antes de desplegar.
- Puertos libres en el host: `8093`, `8099` y `3319` por defecto.

## Variables

Las variables compartidas ya viven en `.env` y **no** se duplican en
`compose.staging.yml`. Las especificas de staging son opcionales:

| Variable | Default | Descripcion |
| --- | --- | --- |
| `STAGING_FRONTEND_PORT` | `8093` | Puerto host del frontend staging. |
| `STAGING_BACKEND_PORT` | `8099` | Puerto host del backend staging. |
| `STAGING_MYSQL_PORT` | `3319` | Puerto host del MySQL staging. |
| `STAGING_APP_PUBLIC_URL` | `http://localhost:8093` | URL publica usada en enlaces salientes. |
| `CD_BACKEND_IMAGE` | `canchadirecta/backend:staging` | Imagen backend inyectada por los scripts. |
| `CD_FRONTEND_IMAGE` | `canchadirecta/frontend:staging` | Imagen frontend inyectada por los scripts. |

Variables obligatorias ya existentes en `.env`: `DB_PASSWORD`,
`DB_MIG_PASSWORD`, `MYSQL_ROOT_PASSWORD` y `MYSQL_PASSWORD`. Para correo y
enlaces: `CD_NOTIFICACIONES_MODO`, `APP_PUBLIC_URL` (staging la sobrescribe con
`STAGING_APP_PUBLIC_URL`), `SMTP_*`.

## Desplegar

Desde la raiz del repositorio:

```powershell
# Tag = hash corto del commit actual
.\scripts\deploy-staging.ps1

# O un tag explicito
.\scripts\deploy-staging.ps1 -Tag v1.2.0
```

El script:

1. Construye `canchadirecta/backend:<tag>` y `canchadirecta/frontend:<tag>` con
   los Dockerfiles existentes.
2. Exporta `CD_BACKEND_IMAGE` / `CD_FRONTEND_IMAGE` y ejecuta
   `docker compose -p canchadirecta-staging -f compose.yml -f compose.mysql.yml -f compose.staging.yml up -d`.
3. Espera hasta 5 minutos a que el healthcheck del backend quede `healthy`.
4. Ejecuta `scripts/smoke.ps1` contra `http://localhost:8099` y MySQL `3319`.
5. Solo si todo pasa, escribe `deploy/.last-good-tag` y rota el tag anterior a
   `deploy/.last-good-tag.previous`.

El stack usa volumen y red propios del proyecto `canchadirecta-staging`; no
comparte datos con el stack de desarrollo (`canchadirecta`).

## Verificar

```powershell
docker compose -p canchadirecta-staging -f compose.yml -f compose.mysql.yml -f compose.staging.yml ps
curl http://localhost:8099/q/health/ready
curl http://localhost:8093/
```

- Frontend: <http://localhost:8093>
- Backend: <http://localhost:8099/q/health/ready>
- MySQL: `localhost:3319`
- Tag desplegado: `Get-Content deploy/.last-good-tag`

## Rollback

```powershell
# Vuelve al tag anterior registrado
.\scripts\rollback.ps1

# O a un tag concreto que exista en el host
.\scripts\rollback.ps1 -Tag c51cec3
```

Rollback **no reconstruye**: valida que `canchadirecta/backend:<tag>` y
`canchadirecta/frontend:<tag>` existan, levanta el stack, espera health, ejecuta
smoke y escribe la evidencia en
`docs/evidencias/despliegue/rollback-yyyyMMdd_HHmmss.txt`. Si el rollback es
correcto, ese tag pasa a ser el ultimo bueno.

## Evidencias

- Deploy: salida de consola del script (build, `compose up`, health y smoke).
- Rollback: archivo de texto en `docs/evidencias/despliegue/` con fecha, tag,
  IDs de imagen, estado del stack, health y salida completa del smoke.
- CI/CD: logs de los jobs `build-push` y `deploy` en GitHub Actions.

## Observaciones aplicadas

- **Puertos aislados:** `compose.staging.yml` usa `!override` en `ports`. Sin
  esto, Compose concatenaria los mapeos y publicaria tambien `8089/8083/3309`,
  chocando con desarrollo.
- **Proyecto aislado:** `-p canchadirecta-staging` separa contenedores, volumen
  MySQL y red; el nombre del compose principal no se modifica.
- **Imagenes inmutables por tag:** se despliega siempre una imagen etiquetada con
  commit/tag, no `latest`, para que el rollback sea reproducible.
- **Solo se marca lo verificado:** `.last-good-tag` se escribe despues del smoke.
- **Secrets de CI:** `secrets` no puede usarse en un `if` a nivel de job en
  GitHub Actions; el workflow evalua `STAGING_HOST` en un paso previo y solo
  ejecuta el SSH si esta configurado.
- **GHCR en minusculas:** GitHub Actions calcula el nombre con
  `${GITHUB_REPOSITORY,,}` porque las referencias Docker exigen minusculas.
- **Sin TLS propio:** staging se publica por HTTP; el TLS debe terminar en un
  proxy inverso externo (ver limitaciones en `docs/DESPLIEGUE.md`).
