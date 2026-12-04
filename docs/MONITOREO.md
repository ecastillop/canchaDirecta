# Monitoreo de CanchaDirecta

## Objetivo

Observar de forma verificable la salud tecnica y el flujo de negocio del backend
Quarkus: disponibilidad, errores HTTP, latencia, memoria JVM y los eventos clave de
reservas y pagos. La pila se apoya en **Micrometer + Prometheus + Grafana** y se
levanta como un override de Docker Compose, sin modificar el stack principal.

## Arquitectura

```
Backend Quarkus (3.40, Java 21)
  |  expone GET /q/metrics  (formato Prometheus)
  v
Prometheus (:9090)  --scrape cada 15s-->  backend:8080/q/metrics
  |  evalua alert.rules.yml
  v
Grafana (:3001)  --datasource provisionada-->  http://prometheus:9090
```

- El backend incorpora la extension `quarkus-micrometer-registry-prometheus`.
- Prometheus y Grafana viven en la red `cd-net` del compose principal.
- Grafana aprovisiona automaticamente datasource y dashboard (sin pasos manuales).

## Metricas expuestas

### HTTP (binder `http-server`)

| Metrica | Uso |
| --- | --- |
| `http_server_requests_seconds_count` | RPS y tasa de errores por `status` |
| `http_server_requests_seconds_bucket` | Latencia p95 mediante `histogram_quantile` |

### JVM / sistema (binders `jvm` y `system`)

| Metrica | Uso |
| --- | --- |
| `jvm_memory_used_bytes{area="heap"}` | Heap usado |
| `jvm_memory_max_bytes{area="heap"}` | Heap maximo (base del % de uso) |
| metricas `system_*` y `process_*` | CPU, carga y proceso (disponibles para exploracion) |

### Negocio (contadores propios, `MetricasNegocio`)

| Nombre | Se incrementa cuando |
| --- | --- |
| `reservas.creadas` | Se crea una reserva nueva (no en el retorno idempotente) |
| `reservas.confirmadas` | `confirmar` o `confirmarComoAdmin` cambian a `CONFIRMADA` |
| `pagos.aprobados` | El pago simulado termina en `APROBADO` |
| `pagos.rechazados` | El pago simulado termina en `RECHAZADO` |

Prometheus normaliza los nombres: `reservas.creadas` se consulta como
`reservas_creadas_total`, etc.

## URLs

| Servicio | URL | Credenciales |
| --- | --- | --- |
| Prometheus | http://127.0.0.1:9090 | sin auth, solo loopback |
| Alertmanager | http://127.0.0.1:9093 | sin auth, solo loopback |
| Alert sink (demo) | http://127.0.0.1:8082 | receptor webhook de alertas |
| Grafana | http://127.0.0.1:3001 | `admin` / `admin` (o `GRAFANA_ADMIN_PASSWORD`) |
| Metricas crudas | http://127.0.0.1:8089/q/metrics | sin autenticacion |

> Prometheus, Alertmanager, Grafana y el sink se publican en **127.0.0.1** (no en
> `0.0.0.0`): no quedan expuestos a la red. En produccion deben ir tras un proxy con
> TLS y autenticacion. El backend tambien se publica solo en `127.0.0.1:${BACKEND_PORT:-8089}`
> para no exponer `/q/metrics`; Nginx lo alcanza por la red interna.

## Como levantar

```powershell
# Pila completa (backend + MySQL aislado + monitoreo)
docker compose -f compose.yml -f compose.mysql.yml -f compose.monitoring.yml up -d --build

# Solo monitoreo (si el backend ya esta levantado)
docker compose -f compose.yml -f compose.mysql.yml -f compose.monitoring.yml up -d prometheus grafana
```

Variables utiles (en `.env` o entorno):

```env
GRAFANA_ADMIN_PASSWORD=admin
PROMETHEUS_PORT=9090
GRAFANA_PORT=3001
```

Para detener: `docker compose -f compose.yml -f compose.mysql.yml -f compose.monitoring.yml down`
(anadir `-v` solo si se desea borrar tambien los volumenes de datos de monitoreo).

## Alertas y umbrales

Definidas en `monitoring/alert.rules.yml`, evaluadas cada 15s:

| Alerta | Expresion | Umbral / duracion | Severidad |
| --- | --- | --- | --- |
| `BackendDown` | `up{job="canchadirecta"} == 0` | 1 min | critical |
| `High5xxRate` | ratio 5xx / total | > 5% durante 5 min | critical |
| `HighP95Latency` | `histogram_quantile(0.95, rate(bucket[5m]))` | > 1 s durante 5 min | warning |
| `JvmHeapHigh` | usado / maximo del heap | > 85% durante 5 min | warning |

Las alertas se evaluan en Prometheus (`/alerts`) y se **envian a Alertmanager**, que las
entrega al receptor `alert-sink` (webhook local definido en `monitoring/alertmanager.yml`).
En produccion se sustituye el sink por correo/Slack/PagerDuty. Verificado el 2026-12-03:
alerta de prueba entregada al sink con `POST /alerts` **HTTP 200**; evidencia en
`docs/evidencias/monitoreo/alertmanager-entrega-20261203.txt`.

## Evidencias esperadas

1. `docker compose ... config` termina con codigo 0 (override valido).
2. `GET http://localhost:8089/q/metrics` devuelve texto Prometheus con
   `jvm_memory_used_bytes`, `http_server_requests_seconds_count` y, tras operar,
   `reservas_creadas_total` / `pagos_aprobados_total`.
3. Prometheus muestra `canchadirecta` como target `UP` en *Status > Targets*.
4. Grafana carga el dashboard "CanchaDirecta - Monitoreo" con los 8 paneles.
5. Al ejecutar un flujo (crear reserva, pagar, confirmar) los contadores de negocio
   aumentan en Grafana/Prometheus.
6. Alertmanager recibe y entrega alertas al sink (`POST /alerts` 200); evidencia en
   `docs/evidencias/monitoreo/alertmanager-entrega-20261203.txt`.

## Interpretacion

- **RPS** y **p95** indican capacidad y experiencia de usuario; un p95 > 1s sostenido
  sugiere cuello de botella en base de datos o bloqueos.
- **Tasa 5xx** distingue fallos del servidor de errores de negocio (4xx), que no cuentan.
- **Heap** cercano al 85% puede preceder a `OutOfMemoryError`; revisar fugas o ajustar
  `-Xmx`.
- **Contadores de negocio** permiten correlacionar carga con conversion: muchas reservas
  creadas y pocas confirmadas/pagadas puede indicar friccion en el flujo.

## Limitaciones

- El simulador de pagos es local y determinista: `pagos.rechazados` solo crece con los
  casos que el simulador decide rechazar, no refleja una pasarela real.
- Los paneles de negocio muestran totales acumulados desde el arranque del proceso; al
  reiniciar el backend los contadores vuelven a cero (no hay persistencia de metricas).
- Los datos de Prometheus y Grafana se guardan en volumenes locales; en un despliegue
  productivo convendria retencion, backup y autenticacion/TLS en ambos servicios.
- Prometheus/Grafana se publican en el host; no deben exponerse a Internet sin proxy y
  control de acceso.
- Alertmanager entrega a un **sink de demo**; para notificaciones reales hay que
  configurar email/Slack/PagerDuty con sus credenciales.


## Evidencias de ejecucion (2026-12-03)

- `GET /q/metrics` responde **HTTP 200**; incluye `reservas_creadas_total` (>0),
  `http_server_requests_seconds_count` y metricas JVM/sistema.
- Prometheus: target `http://backend:8080/q/metrics` en estado **UP** y **4 reglas**
  cargadas (BackendDown, High5xxRate, HighP95Latency, JvmHeapHigh).
- Grafana (http://localhost:3001): datasource **Prometheus** por defecto y dashboard
  **CanchaDirecta - Monitoreo** provisionado; `/api/health` = `database: ok`.
- Logs estructurados JSON en produccion verificados (extension `quarkus-logging-json`).
- Nota: 3000 estaba ocupado por Docker en este equipo; Grafana se publica en **3001**.