# Mantenimiento operativo
`
Guia de las tareas de mantenimiento de CanchaDirecta: jobs internos de la aplicacion,
backups programados con retencion, ensayo de restauracion (restore drill), actualizacion,
rollback, resolucion de problemas y evidencias.
`
> Alcance: este documento y los scripts de `scripts/` **no modifican** el codigo Java, el
> `compose.yml` ni la configuracion de nginx. Solo automatizan operaciones sobre la base de
> datos y dejan evidencia.
`
## 1. Jobs programados existentes (en la aplicacion)
`
Los siguientes trabajos corren **dentro del backend Quarkus** con `@Scheduled`, no en cron
del sistema operativo. Se ejecutan cada 60 segundos y no requieren configuracion externa.
`
| Job | Clase | Frecuencia | Que hace | Configuracion |
|---|---|---|---|---|
| Expiracion de holds | `ExpirarReservasService` | cada 60 s | Pasa a `EXPIRADA` toda reserva `PENDIENTE` sin pago `APROBADO` cuyo hold vencio; libera la franja y registra traza en `historial_reserva`. | `cd.reservas.hold-pago-min` (10), `cd.reservas.expiracion-lote-max` (200) |
| Cierre de reservas | `FinalizarReservasService` | cada 60 s | Pasa a `FINALIZADA` toda reserva `CONFIRMADA` cuyo bloque (`fin`) ya concluyo; registra traza y notifica. | `cd.reservas.finalizacion-lote-max` (200) |
`
Notas:
`
- Los intervalos son fijos (`60s`) en el codigo; los lotes se ajustan en
  `backend/src/main/resources/application.properties`.
- El backend toma bloqueos de fila (`FOR UPDATE`) para no competir con cambios de estado
  hechos por propietarios o titulares.
- En el perfil `test` los temporizadores estan desactivados; las pruebas invocan los casos
  de uso directamente.
- Logs del backend (incluye ejecucion de los jobs):
`
```powershell
docker compose logs backend --tail 200
docker compose logs -f backend
```
`
Si se levantan **varias instancias** del backend, cada una ejecutara sus propios
temporizadores. Para produccion con replicas, conviene ejecutar una sola instancia con los
jobs habilitados o coordinar con un lock distribuido (fuera del alcance actual).
`
## 2. Backups
`
### 2.1 Que se respalda
`
Volcado logico completo de la base `canchadirecta` generado con `mysqldump` **desde dentro
del contenedor** `canchadirecta-mysql-1`:
`
- esquema + datos, `--single-transaction` (sin bloquear escrituras),
- `--routines` y `--triggers`,
- `--set-gtid-purged=OFF` (compatible con restauracion simple),
- `--default-character-set=utf8mb4` (acentos y caracteres especiales correctos).
`
El volcado **no** incluye `CREATE DATABASE` ni `USE`. Para restaurarlo hay que indicar la
base destino al invocar `mysql` (lo hace el restore drill y el procedimiento manual).
`
La contrasena root **no se escribe en la linea de comandos del host**: el comando referencia
`$MYSQL_ROOT_PASSWORD` y es el shell del contenedor quien la expande. Al usar `cmd /c` para
la redireccion, los bytes UTF-8 se escriben tal cual.
`
### 2.2 Ubicacion y nombre
`
- Carpeta por defecto: `db\backups` (relativa a la raiz del proyecto).
- Nombre: `canchadirecta_yyyyMMdd_HHmmss.sql`.
- Retencion por defecto: **14 dias**. Los `.sql` mas antiguos se eliminan despues de crear
  el nuevo backup.
`
### 2.3 Windows (PowerShell)
`
```powershell
# Backup con retencion por defecto (14 dias)
.\scripts\backup.ps1
`
# Retencion personalizada y carpeta alternativa
.\scripts\backup.ps1 -RetentionDias 30
.\scripts\backup.ps1 -Salida D:\respaldos\canchadirecta
```
`
Salida esperada (ruta, tamano, conservados y eliminados):
`
```text
Backup completado.
  Archivo     : D:\...\db\backups\canchadirecta_20261203_020000.sql
  Tamano      : 812,5 KB (832000 bytes)
  Conservados : 5
  Eliminados  : 1 (retencion 14 dias)
```
`
Si el archivo no existe o tiene **1000 bytes o menos**, el script borra el archivo parcial y
termina con error.
`
### 2.4 Programacion en Windows
`
Registra o actualiza la tarea `CanchaDirecta-Backup` para ejecutar el backup todos los dias
a la hora indicada:
`
```powershell
.\scripts\backup-schedule.ps1
.\scripts\backup-schedule.ps1 -Hora 03:30 -RetentionDias 30
```
`
- Intenta registrarla con `RunLevel Highest`. Si el usuario no es administrador, lo informa
  y registra la tarea sin elevacion.
- Para crear/modificar tareas puede requerirse una consola **como administrador**.
- Hora local del equipo donde corre el Programador de tareas.
- Verificacion:
`
```powershell
Get-ScheduledTask -TaskName 'CanchaDirecta-Backup' | Format-List TaskName,State
Get-ScheduledTaskInfo -TaskName 'CanchaDirecta-Backup'
Start-ScheduledTask -TaskName 'CanchaDirecta-Backup'   # ejecucion manual de prueba
```
`
Si el equipo esta apagado a la hora programada, la tarea no se ejecuta salvo que se configure
"Run task as soon as possible after a scheduled start is missed" en el Programador de tareas.
`
### 2.5 Linux (cron)
`
```bash
chmod +x scripts/backup.sh
./scripts/backup.sh
RETENTION_DIAS=30 ./scripts/backup.sh
SALIDA=/var/backups/canchadirecta ./scripts/backup.sh
```
`
Programacion diaria a las 02:00 (editar con `crontab -e`):
`
```cron
0 2 * * * "/ruta/al/proyecto/scripts/backup.sh" >> "/ruta/al/proyecto/db/backups/backup.log" 2>&1
```
`
`scripts/backup-schedule.ps1` imprime esta linea ya adaptada a la ruta del proyecto.
`
La version Linux aplica retencion con:
`
```bash
find "$SALIDA" -maxdepth 1 -type f -name 'canchadirecta_*.sql' -mtime +"$RETENTION_DIAS" -delete
```
`
### 2.6 Recomendaciones de operacion
`
- Copiar periodicamente `db/backups` a un almacenamiento externo (otro disco, NAS o nube):
  un backup en el mismo equipo no protege contra perdida del disco.
- Revisar espacio libre antes de programar retenciones largas.
- Probar la restauracion (seccion 3) al menos una vez al mes y tras cambios de esquema.
- No versionar los `.sql` de backup en git (pueden contener datos personales).
`
## 3. Restore drill (ensayo de restauracion)
`
El ensayo demuestra que un backup es restaurable **sin tocar la base real**.
`
```powershell
# Prueba el backup mas reciente de db\backups
.\scripts\backup-restore-drill.ps1
`
# Prueba un backup concreto
.\scripts\backup-restore-drill.ps1 -Backup db\backups\canchadirecta_20261203_020000.sql
```
`
Que hace:
`
1. Localiza el backup indicado o el mas reciente.
2. Crea la base temporal `canchadirecta_restore_test` (utf8mb4).
3. Restaura el volcado en esa base temporal.
4. Verifica `SELECT COUNT(*)` de `usuario`, `reserva` y `cancha`.
5. Escribe la evidencia en
   `docs\evidencias\mantenimiento\restore-drill-yyyyMMdd_HHmmss.txt`.
6. Elimina la base temporal, incluso si la restauracion falla.
`
La base real `canchadirecta` solo se lee (conteos antes y despues como control). El script
aborta si la base temporal coincidiera con la base real.
`
Evidencia generada (ejemplo):
`
```text
CanchaDirecta - Evidencia de restore drill
==========================================
Fecha                : 2026-12-03 10:15:42
Backup probado       : D:\...\db\backups\canchadirecta_20261203_020000.sql
Tamano backup        : 832000 bytes
Base temporal        : canchadirecta_restore_test (creada y eliminada en este ensayo)
Base real            : canchadirecta (solo lectura de conteos)
`
Conteos restaurados en la base temporal:
  usuario : 225
  reserva : 793
  cancha  : 139
...
Resultado             : OK - restauracion y verificacion completadas
```
`
### 3.1 Restauracion manual sobre la base real
`
> **Advertencia:** esto reemplaza los datos actuales. Hacerlo solo con el backend detenido y
> despues de generar un backup del estado actual.
`
```powershell
# 1) Backup del estado actual
.\scripts\backup.ps1
`
# 2) Detener backend/frontend para evitar escrituras
docker compose stop backend frontend
`
# 3) Restaurar el .sql en la base real (el volcado no trae CREATE DATABASE)
cmd /c "docker exec -i canchadirecta-mysql-1 sh -c `"mysql -uroot -p$MYSQL_ROOT_PASSWORD --default-character-set=utf8mb4 canchadirecta`" < `"db\backups\canchadirecta_20261203_020000.sql`""
`
# 4) Verificar conteos y volver a levantar
docker compose start backend frontend
```
`
En PowerShell, recuerda escapar `$MYSQL_ROOT_PASSWORD` con backtick si construyes el comando
en una cadena con comillas dobles. Si prefieres usar el cliente MySQL del host, `db-import.ps1`
sirve para volcados creados con `db-export.ps1`, pero **no** para los backups del contenedor
porque la conexion/puerto pueden diferir; usa `docker exec` como arriba.
`
## 4. Actualizacion y rollback
`
Procedimiento recomendado para desplegar una nueva version:
`
1. **Backup previo obligatorio**
`
   ```powershell
   .\scripts\backup.ps1
   ```
`
2. **Construir y levantar la nueva version**
`
   ```powershell
   docker compose build
   docker compose up -d
   ```
`
   Flyway aplica las migraciones pendientes al arrancar el backend. Revisa los logs:
`
   ```powershell
   docker compose logs backend --tail 200
   ```
`
3. **Verificar** con el smoke test:
`
   ```powershell
   .\scripts\smoke.ps1
   ```
`
4. **Rollback de aplicacion** (sin cambios de datos): volver a la imagen/commit anterior.
`
   ```powershell
   git checkout <commit-anterior>
   docker compose build
   docker compose up -d
   ```
`
5. **Rollback de datos:** si una migracion o un despliegue dejo datos inconsistentes,
   detener backend/frontend, restaurar el backup previo con el procedimiento de la seccion
   3.1 y volver a arrancar. Coordinar con el responsable del proyecto antes de restaurar en
   produccion: los cambios posteriores al backup se pierden.
`
Las migraciones Flyway no se revierten automaticamente; para deshacer un cambio de esquema
se necesita una migracion correctiva nueva o restaurar el backup.
`
## 5. Resolucion de problemas
`
| Sintoma | Causa probable | Accion |
|---|---|---|
| `docker: not found` / error de conexion | Docker Desktop no iniciado o CLI fuera del PATH | Iniciar Docker Desktop; verificar `docker ps` |
| No aparece `canchadirecta-mysql-1` | Contenedor caido o con otro nombre | `docker compose ps`; `docker compose up -d mysql`; ajustar `$Contenedor` en el script si el nombre cambio |
| `Access denied for user 'root'` | `MYSQL_ROOT_PASSWORD` ausente o distinta en el contenedor | `docker exec canchadirecta-mysql-1 sh -c 'test -n "$MYSQL_ROOT_PASSWORD" && echo OK'`; revisar `.env` y recrear el servicio si cambio |
| Backup de 0 bytes o muy pequeno | `mysqldump` fallo, disco lleno o permisos | El script borra el archivo parcial y muestra el error; revisar espacio libre y `docker logs canchadirecta-mysql-1` |
| Acentos corruptos en el `.sql` | Redireccion recodificada por la consola | Usar los scripts (redirigen con `cmd /c`) y no volcar `mysqldump` por la consola de PowerShell |
| La tarea programada no corre | Falta de permisos, equipo apagado, usuario sin sesion, ExecutionPolicy | Registrar como administrador; revisar `Get-ScheduledTaskInfo`; probar `Start-ScheduledTask`; revisar el historial de la tarea |
| La tarea corre pero no crea backup | Ruta relativa mal resuelta o Docker no disponible para esa cuenta | Usar ruta absoluta al script; verificar que la cuenta de la tarea pueda usar Docker |
| Restore drill falla al crear la base | Nombre existente con otro motor/colacion o permisos | El script hace `DROP DATABASE IF EXISTS canchadirecta_restore_test`; verificar que el usuario root tenga permisos |
| `ERROR 1273 ... collation` al restaurar | Backup de otra version/colacion | Revisar `SELECT @@version`; restaurar en MySQL 8.4; no cambiar la colacion de la base real |
| Disco lleno durante el backup | Retencion demasiado larga o backups externos | Acortar `RetentionDias`, mover backups a otro volumen, limpiar archivos `.tmp` |
`
Comandos de diagnostico:
`
```powershell
docker ps --filter "name=canchadirecta"
docker logs --tail 100 canchadirecta-mysql-1
docker exec canchadirecta-mysql-1 sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SELECT VERSION()"'
Get-ChildItem db\backups | Sort-Object LastWriteTime -Descending | Select-Object -First 5 Name,Length,LastWriteTime
Get-PSDrive -PSProvider FileSystem
```
`
## 6. Evidencias
`
- Carpeta: `docs\evidencias\mantenimiento\`.
- El restore drill crea `restore-drill-yyyyMMdd_HHmmss.txt` con fecha, backup, conteos
  restaurados, conteos de la base real antes/despues y resultado.
- Las evidencias no contienen contrasenas. Se pueden adjuntar al informe de mantenimiento
  y versionar en git.
- Para el backup programado, la salida queda en el historial de la tarea (Windows) o en
  `db/backups/backup.log` (cron Linux).
`
## 7. Comandos rapidos
`
```powershell
# Backup inmediato y verificacion de archivos
.\scripts\backup.ps1
Get-ChildItem db\backups | Sort-Object LastWriteTime -Descending | Select-Object -First 3 Name,Length,LastWriteTime
`
# Programar backup diario a las 02:00
.\scripts\backup-schedule.ps1 -Hora 02:00 -RetentionDias 14
`
# Restore drill con evidencia
.\scripts\backup-restore-drill.ps1
`
# Estado de los jobs de la aplicacion
docker compose logs backend --tail 200
```
`
```bash
# Linux / cron
chmod +x scripts/backup.sh
./scripts/backup.sh
crontab -e   # agregar la linea que imprime backup-schedule.ps1
```
`
## 8. Evidencias ejecutadas (2026-12-03)
`
- Backup real: `db/backups/canchadirecta_20261203_164123.sql` (~769 KB).
- Retencion probada: con `-RetentionDias 1` se conservaron los vigentes y se elimino
  el backup ficticio antiguo.
- Restore drill OK: `usuario=225`, `reserva=793`, `cancha=139`; la base real no
  cambio y la base temporal `canchadirecta_restore_test` fue eliminada.
  Evidencia: `docs/evidencias/mantenimiento/restore-drill_20261203_164206.txt`.
- Programacion real: el servicio **`backup`** de `compose.maintenance.yml` queda
  programado en el stack (backup al arrancar + cada 24 h, retencion 14 d). Evidencia:
  `db/backups/canchadirecta_20261203_221140.sql` (800 961 bytes) y log
  `[backup] OK ... retencion 14d`.
- Alternativa host: `scripts/backup-schedule.ps1` registra la tarea Windows
  `CanchaDirecta-Backup` (02:00) si se prefiere respaldar desde el anfitrion.
## 9. Backup programado en contenedor (recomendado)
`
compose.maintenance.yml agrega un servicio `backup` (imagen `mysql:8.4`) que:
`
- Genera un backup **al arrancar** y luego cada `BACKUP_INTERVAL_SECONDS` (24 h por defecto).
- Aplica retencion `BACKUP_RETENTION_DIAS` (14 dias por defecto).
- Escribe en `db/backups` (ignorado por Git) y verifica que el archivo supere 1000 bytes.
`
`powershell
docker compose -f compose.yml -f compose.mysql.yml -f compose.maintenance.yml up -d backup
docker logs -f canchadirecta-backup-1
`
`
Evidencia 2026-12-03: `canchadirecta_20261203_221140.sql` (800 961 bytes) y log
`[backup] OK ... (800961 bytes); retencion 14d`. El contenedor queda corriendo y repite
cada 24 h; no requiere tarea del sistema operativo.