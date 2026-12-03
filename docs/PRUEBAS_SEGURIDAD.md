# Pruebas de seguridad

Este documento describe las pruebas de seguridad automatizadas y manuales que se
ejecutan sobre CanchaDirecta, como complemento a los controles ya descritos en
[`docs/SEGURIDAD.md`](SEGURIDAD.md).

## 1. Alcance

| Area | Que se verifica |
|---|---|
| Autenticacion | Login con bcrypt, JWT HS256, refresh opaco con rotacion, revocacion de sesiones, recuperacion de contrasena |
| Autorizacion / *ownership* | `@RolesAllowed("PLATFORM_ADMIN")`, ownership de establecimientos, canchas, reservas y liquidaciones; IDOR |
| Inyeccion | Consultas parametrizadas en la capa de persistencia; ausencia de SQL concatenado |
| XSS | Renderizado de Angular (escape por defecto); contenido de usuario en plantillas |
| CSRF | API con `Authorization: Bearer` (no cookies de sesion); CORS restringido a `%dev` |
| Cabeceras HTTP | `server_tokens off`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` en Nginx |
| Secretos | Clave JWT en `.secrets/` fuera del repositorio; Gitleaks sobre historial y arbol de trabajo |
| Dependencias | Trivy sobre el repositorio (librerias, configuracion, secretos) y `npm audit` del frontend |
| Rate limiting | Bloqueo en memoria por correo tras 5 fallos de login (S-4) |
| JWT | Firma HS256, expiracion, `iss`, `sub` y `groups`; no se aceptan tokens sin firmar |

Fuera de alcance: pruebas de carga, *fuzzing* de red, pentesting manual profundo y
TLS de extremo a extremo (ver limitaciones).

## 2. Herramientas y comandos

### CI (`.github/workflows/security.yml`)

Se ejecuta en `push` a `main`/`master`, en *pull requests*, manualmente
(`workflow_dispatch`) y semanalmente (lunes 06:00 UTC).

| Job | Herramienta | Salida |
|---|---|---|
| `trivy-filesystem` | `aquasecurity/trivy-action@0.28.0`, severidad `HIGH,CRITICAL`, formato SARIF, `ignore-unfixed` | `trivy-results.sarif` subido a code scanning |
| `gitleaks` | `zricethezav/gitleaks:latest` dentro de Docker | `gitleaks.sarif` como artefacto |
| `npm-audit` | `npm audit --omit=dev --audit-level=high` en `frontend/` | `npm-audit.txt` como artefacto |

Los tres jobs son **informativos**: no bloquean el pipeline por hallazgos
(`exit-code 0`, `continue-on-error`). El objetivo es visibilidad y seguimiento,
no un *gate* de merge.

### Local (Windows / Linux)

```powershell
# Windows
./scripts/security-scan.ps1
```

```bash
# Linux / macOS
./scripts/security-scan.sh
```

Los scripts ejecutan, si Docker esta disponible:

```bash
# Trivy: dependencias, secretos y configuracion del repositorio
docker run --rm -v "$PWD:/repo:ro" aquasec/trivy:latest \
  fs /repo --severity HIGH,CRITICAL --scanners vuln,secret,misconfig --no-progress

# Gitleaks: secretos (redactados)
docker run --rm -v "$PWD:/repo:ro" zricethezav/gitleaks:latest \
  detect --source /repo --verbose --redact --no-banner

# OWASP ZAP baseline (frontend levantado en http://localhost:8083)
docker run --rm --add-host=host.docker.internal:host-gateway \
  -v "$PWD/docs/evidencias/seguridad:/zap/wrk/:rw" ghcr.io/zaproxy/zap-stable \
  zap-baseline.py -t http://host.docker.internal:8083 \
  -r zap.html -w zap.md -J zap.json -I

# Dependencias del frontend
cd frontend
npm audit --omit=dev --audit-level=high
```

## 3. Hallazgos y estado

Esta tabla enlaza los riesgos aceptados en `docs/SEGURIDAD.md` con su estado y la
prueba que los cubre. Los resultados concretos de cada ejecucion se guardan como
evidencias (seccion 4); no se transcriben hallazgos sin haber ejecutado el escaneo.

| # | Riesgo | Severidad | Estado | Prueba / remediacion |
|---|---|---|---|---|
| S-1 | Sin HTTPS (TLS terminado por el proxy en produccion) | Alta (en produccion) | Aceptado en local | Terminar TLS en el proxy; `X-Forwarded-Proto` ya se propaga en `/api/` |
| S-2 | Token de recuperacion en el log del notificador simulado | Media | Documentado; desactivable | `cd.notificaciones.registrar-token-en-log=false`; Gitleaks no debe hallar `.secrets/` versionado |
| S-3 | Autorizacion por *ownership* de recursos | Alta | Implementada | Tests de `403`/`404`; ZAP y pruebas funcionales de IDOR |
| S-4 | Sin limitacion de intentos de login | Media | Implementado en memoria | `LimitadorIntentosLogin` (5 fallos -> 5 min); en cluster requiere almacen compartido |
| S-5 | Sin verificacion de correo efectiva | Media | Implementada, desactivada por defecto | `usuario.correo_verificado` + `EMAIL_VERIFY`; activar `cd.auth.requerir-correo-verificado=true` |
| S-6 | Sin escaneo automatizado de dependencias en CI | Media | **Resuelto por este cambio** | Jobs `trivy-filesystem` y `npm-audit` en `.github/workflows/security.yml` |
| N-1 | Cabeceras de seguridad ausentes en Nginx | Baja/Media | **Resuelto por este cambio** | `server_tokens off` y cabeceras en `frontend/nginx.conf` |
| N-2 | Sin CSP estricta (Angular/Leaflet la requieren ajustada) | Baja | Recomendado para produccion | Ver comentario en `frontend/nginx.conf`; definir CSP con `nonce`/hashes antes de imponerla |
| G-1 | Gitleaks: 90 coincidencias `generic-api-key` (fixtures, dump y scripts e2e/humo) | Baja/Media | **Resuelto** | Gitleaks **0 leaks** con `.gitleaks.toml`; ademas el dump `db/canchadirecta.sql` se saco de Git (`git rm --cached`) y quedo en `.gitignore` |
| S-7 | Monitoreo con credenciales por defecto / puertos expuestos | Media | Mitigado parcialmente | Prometheus, Alertmanager, Grafana y sink publicados solo en `127.0.0.1`; Grafana usa `GRAFANA_ADMIN_PASSWORD` (cambiar el default `admin`) y en produccion requiere TLS/auth por proxy |

> Nota: las severidades de S-1..S-6 reflejan impacto potencial, no resultados de
> un escaneo. Los hallazgos reales de Trivy/Gitleaks/ZAP/npm audit se anexan como
> evidencia y deben revisarse en cada ejecucion.

### Resultado de la ejecucion local (2026-12-03)

| Herramienta | Resultado | Evidencia |
|---|---|---|
| **Trivy image (backend)** | **0 HIGH / 0 CRITICAL** | `trivy-image-backend.txt` |
| **Trivy image (frontend)** | **0 HIGH / 0 CRITICAL** tras actualizar `nginx:1.27-alpine` → `nginx:1.29-alpine` + `apk upgrade`. Antes: 80 (3 CRITICAL, 77 HIGH) por OpenSSL/Brotli. | `trivy-image-frontend.txt` |
| **Trivy config** | **1 HIGH**: DS-0002 (Dockerfile frontend sin `USER` no-root). Riesgo aceptado documentado; remediacion: migrar a `nginx-unprivileged` en `:8080`. | `trivy-config.txt` |
| **Gitleaks** | **0 leaks** con `.gitleaks.toml` (excluye fixtures de test, smoke/E2E y dump demo con hashes bcrypt/SHA-256). Antes: 90 coincidencias triadas como falsos positivos/datos demo. | `gitleaks.txt` |
| **OWASP ZAP baseline** | **0 FAIL, 1 Medium (CSP), 3 Low, 63 PASS** (5 avisos). Medium: CSP no definida; Low: COEP/CORP/Dangerous JS (bundle Angular). Non-Storable Content y Modern Web Application son informativos. COOP si esta; CSP/COEP no se imponen para no romper Leaflet/tiles y HSTS requiere TLS. | `zap.html`, `zap.md`, `zap.json`, `zap.txt` |
| **npm audit (produccion)** | **0 vulnerabilidades** | `npm-audit.txt` |
| **Trivy fs (repositorio)** | Limitacion de entorno: `429 Too Many Requests` de Maven Central al resolver dependencias Java. Se cubre con escaneo de imagenes y con CI (cache Maven). | — |

> El dump `db/canchadirecta.sql` **dejo de versionarse** (`git rm --cached` +
> `.gitignore`). El archivo local contiene hashes bcrypt y SHA-256 (no secretos en
> claro) y PII de demo; no se publica. Purgar el historial con `git filter-repo` queda
> como tarea recomendada antes de abrir el repositorio.

## 4. Evidencias esperadas

Los scripts locales escriben en `docs/evidencias/seguridad/`:

| Archivo | Origen | Contenido |
|---|---|---|
| `trivy-image-backend.txt` | Trivy image | Vulnerabilidades HIGH/CRITICAL de la imagen backend (0) |
| `trivy-image-frontend.txt` | Trivy image | Vulnerabilidades HIGH/CRITICAL de la imagen frontend (0 tras actualizar base) |
| `trivy-config.txt` | Trivy config | Misconfiguraciones de Dockerfile/Compose (DS-0002) |
| `gitleaks.txt` | Gitleaks (historial) | Secretos detectados con `.gitleaks.toml` (0 leaks) |
| `gitleaks-worktree.txt` | Gitleaks (árbol de trabajo) | Escaneo `--no-git` de archivos no commiteados (0 leaks) |
| `zap.html` | ZAP baseline | Informe HTML navegable |
| `zap.md` | ZAP baseline | Informe Markdown |
| `zap.json` | ZAP baseline | Informe JSON para procesamiento |
| `zap.txt` | ZAP baseline | Salida de consola del escaneo |
| `npm-audit.txt` | npm audit | Dependencias de produccion del frontend (0) |

En CI, los artefactos son `trivy-results.sarif` (code scanning), `gitleaks-sarif`
y `npm-audit`.

> `docs/evidencias/seguridad/` puede contener resultados con rutas internas o
> detalles de infraestructura. Revisar antes de publicarlo en un repositorio
> publico.

## 5. Conclusion

- La superficie de dependencias queda cubierta por Trivy (repositorio) y
  `npm audit` (frontend), cerrando S-6.
- La deteccion de secretos se automatiza con Gitleaks y **bloquea** el pipeline si
  hay hallazgos fuera de `.gitleaks.toml`; `npm audit` tambien es bloqueante y Trivy
  usa `exit-code: 1` para HIGH/CRITICAL.
- Nginx deja de anunciar su version y envia cabeceras defensivas basicas sin
  romper el enrutado de la SPA ni los proxies `/api`, `/q`, `/osm`.
- ZAP baseline aporta una comprobacion pasiva de configuracion y cabeceras sobre
  la aplicacion ya desplegada.

## 6. Limitaciones

- **ZAP requiere la aplicacion levantada** en `http://localhost:8083` (contenedor
  `frontend`). Si no responde, el script lo reporta y omite el escaneo.
- En Docker Desktop, `host.docker.internal` resuelve al host; en Linux se usa
  `--add-host=host.docker.internal:host-gateway`.
- **TLS no se prueba en local**: no hay HTTPS (S-1). En produccion el TLS debe
  terminar en el proxy y validarse alli.
- Trivy/Gitleaks descargan imagenes y bases de datos; sin red no pueden ejecutarse
  (los scripts lo reportan y continuan).
- `npm audit` depende del registro npm y del `package-lock.json`; no sustituye a
  un analisis de composicion de software completo (SBOM, licencias).
- Las cabeceras de seguridad se declaran en el bloque `server` y se **repiten**
  en las `location` que definen su propio `add_header` (`/index.html`, assets,
  `/osm/tiles/`), porque Nginx no las hereda en ese caso. Al anadir una nueva
  `location` con `add_header`, repetir tambien estas cabeceras.
- La CSP estricta **no** se impone porque Angular y Leaflet usan estilos y
  recursos inline; debe disenarse con `nonce`/hashes antes de activarla.
