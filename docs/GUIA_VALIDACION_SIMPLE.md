# Guion de demostración de CanchaDirecta

> **Objetivo:** demostrar la rúbrica **sin ejecutar comandos** frente al docente.
> Todo se hace con clics: la aplicación, Grafana, GitHub y el Explorador de archivos.
> Tiempo total: 15–20 minutos.

---

## 0. Antes de la demo (solo tú, 5 minutos)

1. Abre **Docker Desktop** y comprueba que todos los contenedores estén en verde.
2. Abre estas pestañas en el navegador, en este orden:

| # | Pestaña | Dirección |
|---|---|---|
| 1 | Aplicación | http://localhost:8083 |
| 2 | Grafana (monitor de salud) | http://127.0.0.1:3001 |
| 3 | Prometheus (estado de servicios) | http://127.0.0.1:9090/targets |
| 4 | Alertmanager (alertas) | http://127.0.0.1:9093 |
| 5 | GitHub Actions | https://github.com/ecastillop/canchaDirecta/actions |
| 6 | Carpeta de evidencias | `docs\evidencias` y `docs\final` |

3. En Grafana, inicia sesión con **admin / admin** y deja abierto el panel
   **CanchaDirecta - Monitoreo**:
   http://127.0.0.1:3001/d/canchadirecta-monitoring

### Cuentas que funcionan ahora mismo

| Rol | Correo | Clave |
|---|---|---|
| Administrador | `admin@canchadirecta.pe` | `12345678` |
| Cliente real | `elvis.castillo.pe@gmail.com` | `12345678` |
| Cliente alterno | `jorge.chavez@gmail.com` | `12345678` |
| Propietario | `propietario.dev@canchadirecta.pe` | `12345678` |
| Operador de recepción | `operador.dev@canchadirecta.pe` | `12345678` |

> **No ejecutes `demo-reset` antes de la demo.** Borra la base actual
> (233 usuarios, 108 sedes, 332 reservas) y cambia las cuentas.

---

## 1. Primer minuto: qué es el sistema

Muestra la página de inicio y di:

> "CanchaDirecta es una plataforma web para buscar, comparar y reservar canchas
> deportivas. Tiene cuatro perfiles: cliente, propietario, operador de recepción y
> administrador. Está construida con Angular, Quarkus y MySQL, y corre completa en
> Docker."

Señala el buscador de la portada y los filtros por deporte, distrito y fecha.

---

## 2. Funcionalidad: el flujo completo (6–8 minutos)

### 2.1 Cliente reserva y paga

1. Entra con **elvis.castillo.pe@gmail.com** (o `jorge.chavez@gmail.com`).
2. Ve a **Espacios** (`/canchas`).
3. Aplica un filtro: deporte, distrito o precio máximo. Di: *"Los filtros se combinan
   y el listado se actualiza en el momento"*.
4. Abre una cancha. Muestra fotos, precio, capacidad, normativas y reseñas.
5. Elige un día y una hora libre.
6. Marca **Agregar cochera** si la cancha lo permite. Di: *"La cochera es opcional y
   se suma al total"*.
7. Confirma la reserva y paga con el **simulador de pago**.
8. Ve a **Mis reservas**. Muestra el estado y el comprobante.

**Requisitos que cubre:** RF-01, RF-03, RF-04, RF-05, RF-10, RF-11, RF-14, RF-15,
RF-19, RF-23.

### 2.2 Propietario confirma y ve sus ingresos

1. Cierra sesión y entra con **propietario.dev@canchadirecta.pe**.
2. En **Panel** muestra:
   - métricas del negocio (`/panel/metricas`),
   - reservas recibidas (`/panel/reservas`),
   - agenda (`/panel/agenda`),
   - promociones (`/panel/promociones`),
   - liquidaciones (`/panel/liquidaciones`).
3. Confirma la reserva que acaba de crear el cliente.
4. En **Liquidaciones**, muestra el desglose: monto bruto, comisión y neto.

**Requisitos que cubre:** RF-06, RF-07, RF-08, RF-09, RF-16.

### 2.3 Operador de recepción cobra en sede

1. Entra con **operador.dev@canchadirecta.pe**.
2. En **Recepción** muestra la agenda del día y el resumen del turno.
3. Abre **Cobros** y aprueba el pago pendiente.
4. Muestra **Incidencias** y una reserva presencial (**Nueva**).

**Requisitos que cubre:** RF-14, RF-17, RF-20.

### 2.4 Administrador supervisa toda la plataforma

1. Entra con **admin@canchadirecta.pe**.
2. En **Visión global** (`/admin`) muestra los indicadores: ingresos aprobados,
   reservas del periodo, sedes activas y usuarios registrados.
3. **Supervisión** (`/admin/supervision`): reservas, pagos y establecimientos.
4. **Reportes** (`/admin/reportes`): serie diaria de reservas e ingresos.
5. **Auditoría** (`/admin/auditoria`): eventos y acciones administrativas.
6. **Usuarios** (`/admin/usuarios`): roles y permisos.
7. **Configuración** (`/admin/configuracion`): comisión, ventanas de cancelación y
   anticipación.

**Requisitos que cubre:** RF-21, RF-22.

### 2.5 Soporte y calificaciones (opcional, 1 minuto)

- En **Ayuda**, crea un reclamo. Luego muéstralo en **Admin → Reclamos**.
- En el detalle de una cancha, muestra las reseñas existentes. Una calificación solo
  se permite cuando la reserva está **finalizada** (RF-23).

---

## 3. Pruebas (1 minuto)

No ejecutes nada. Abre:

1. `docs\final\Casos_de_Prueba_CanchaDirectaFC.xlsx`
   - Hoja **Casos de prueba**: 50 casos con resultado.
   - Hoja **Reporte**: resumen por módulo y prioridad.
2. `docs\RESULTADOS_PRUEBAS.md`: registro de ejecuciones.
3. En GitHub → **Actions**, muestra las ejecuciones en verde (pruebas y seguridad).

Di:

> "Son 50 casos documentados: 46 pasan, 3 quedaron bloqueados por estar fuera del
> alcance académico (pasarela real, devolución bancaria y SSL productivo) y 1 defecto
> de zona horaria quedó documentado y analizado. Además hay 153 verificaciones
> automáticas de humo y 167 pruebas de backend."

> **Importante:** no digas "100% de pruebas pasan". Di "100% de los casos están
> ejecutados y documentados; los bloqueados son por alcance, no por fallas ocultas".

---

## 4. Monitoreo (5 puntos) — 3 minutos

### 4.1 Monitor de salud visual (Grafana)

1. Abre http://127.0.0.1:3001 → inicia sesión **admin / admin**.
2. Abre el panel **CanchaDirecta - Monitoreo**.
3. Recorre los paneles:
   - disponibilidad del backend,
   - peticiones por segundo,
   - errores 5xx,
   - latencia p95,
   - memoria de la JVM,
   - contadores de negocio: reservas creadas/confirmadas y pagos aprobados/rechazados.

Di:

> "El administrador puede ver el estado del sistema en tiempo real desde este panel.
> Las métricas salen del backend y las recoge Prometheus."

### 4.2 Estado de los servicios

1. Abre http://127.0.0.1:9090/targets.
2. Muestra `canchadirecta` en **UP**.
3. Abre http://127.0.0.1:9093 y muestra las reglas de alerta:
   - Backend caído,
   - tasa alta de errores 5xx,
   - latencia p95 alta,
   - memoria JVM alta.

### 4.3 Salud directa del backend

Abre http://localhost:8089/q/health/ready en el navegador. Debe decir `UP`.

> No es un comando: es una página web que el administrador puede abrir.

### 4.4 Contenedores

En **Docker Desktop** muestra todos los contenedores en verde:
aplicación, base de datos, Prometheus, Grafana, Alertmanager y respaldos.

**Evidencias de respaldo:** `docs\MONITOREO.md` y
`docs\evidencias\monitoreo\verificacion-20261203.txt`.

---

## 5. Mantenimiento y respaldos (5 puntos) — 2 minutos

1. Abre la carpeta `db\backups` en el Explorador de Windows.
   - Hay respaldos `.sql` con fecha y hora del día.
   - El más reciente pesa ~800 KB.
2. Abre `docs\evidencias\mantenimiento\restore-drill_20261203_164206.txt`.
   - Muestra que un respaldo se restauró en una base de prueba:
     **225 usuarios, 793 reservas, 139 canchas**, sin tocar la base real.
3. En Docker Desktop, muestra el contenedor **backup** en ejecución.
4. Abre `docs\MANTENIMIENTO.md` si el docente pide el procedimiento.

Di:

> "El respaldo corre al arrancar y cada 24 horas, con retención. Además se probó una
> restauración completa en una base aparte."

---

## 6. Seguridad (2 puntos) — 2 minutos

1. En la aplicación, presiona **F12** → pestaña **Network** → recarga.
2. Haz clic en la primera petición y abre **Response Headers**.
   - Muestra `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` y
     `Permissions-Policy`.
3. En GitHub → **Actions**, abre el workflow de **seguridad** y muestra:
   - Gitleaks: 0 fugas,
   - Trivy: 0 fallos altos/críticos,
   - `npm audit`: 0 vulnerabilidades.
4. Abre `docs\PRUEBAS_SEGURIDAD.md` para el resumen de ZAP.

Di con honestidad:

> "Quedan pendientes CSP y HSTS; están documentados como mejora, no ocultos."

---

## 7. Despliegue y vuelta atrás (2 puntos) — 2 minutos

1. En GitHub, abre **Actions → CD** y muestra una ejecución en verde.
2. Abre **Releases/Tags** y muestra la versión `0.1.0`.
3. Abre `deploy\README.md` y `docs\DESPLIEGUE.md`.
4. Abre `docs\evidencias\despliegue\rollback-20261203_165237.txt`.
   - Muestra el ensayo real: publicar → volver a la versión anterior → health OK.

Di:

> "El despliegue es reproducible con Docker y existe un procedimiento probado de
> rollback entre dos versiones."

---

## 8. Documentación (2 minutos)

Abre `docs\final` y muestra:

| Documento | Qué enseña |
|---|---|
| `Final-Canchas Deportivas.docx` | informe completo y anexos |
| `Manual_Usuario_CanchaDirecta.docx` | guía por perfil |
| `Manual_Tecnico_CanchaDirecta.docx` | arquitectura, API y despliegue |
| `Casos_de_Prueba_CanchaDirectaFC.xlsx` | matriz de pruebas |

Y en `docs\`: `ARQUITECTURA.md`, `MODELO_DATOS.md`, `TRAZABILIDAD.md`,
`LIMITACIONES_CONOCIDAS.md`.

---

## 9. Sustentación oral (2 puntos) — preguntas probables

| Pregunta | Respuesta corta |
|---|---|
| ¿Cómo evitan reservas duplicadas? | Validación de solapamiento en backend + restricciones en base de datos; no solo en la interfaz. |
| ¿Cómo funciona el pago? | Simulador de pasarela: registra pago, comisión y liquidación; la pasarela real está fuera del alcance académico. |
| ¿Cómo monitorean? | Micrometer expone métricas, Prometheus las recoge, Grafana las muestra y Alertmanager avisa. |
| ¿Qué pasa si se cae la base? | Hay respaldos automáticos cada 24 h y un restore drill probado. |
| ¿Qué falta? | CSP/HSTS, pasarela real, SSL productivo y la defensa oral. Todo está en `LIMITACIONES_CONOCIDAS.md`. |
| ¿Por qué Quarkus/Angular? | Backend liviano y rápido, frontend moderno y responsivo; ambos con pruebas automatizadas. |

---

## 10. Matriz rápida: rúbrica → dónde se demuestra

> Estos son los criterios que quedaron registrados en el proyecto. **No tengo el
> archivo físico de la rúbrica**; si tiene más filas, pásamelo y completo la matriz.

| Criterio | Pts | Dónde se demuestra | Estado |
|---|---:|---|---|
| Monitoreo | 5 | Grafana, Prometheus, Alertmanager, `/q/health/ready`, Docker Desktop | Cubierto |
| Mantenimiento | 5 | `db\backups`, restore drill, contenedor backup | Cubierto |
| Seguridad | 2 | DevTools, GitHub Actions, ZAP/Trivy/Gitleaks | Cubierto; CSP/HSTS pendientes |
| Despliegue | 2 | GitHub Actions CD, tags, rollback | Cubierto |
| Sustentación oral | 2 | Sección 9 de este guion | Depende de ti |
| Funcionalidad | — | Sección 2 (flujo completo) | Cubierto |
| Documentación | — | Sección 8 | Cubierto |

---

## 11. Plan B si falla algo

- **Si Grafana no abre:** muestra las capturas de `docs\evidencias\ui\` y el archivo
  `docs\evidencias\monitoreo\verificacion-20261203.txt`.
- **Si no hay internet:** el despliegue se muestra con las capturas de GitHub en
  `docs\evidencias\despliegue\`.
- **Si Docker no arranca:** muestra la aplicación con las capturas de
  `docs\evidencias\ui\` y los documentos finales. La demo pierde el vivo, pero la
  evidencia queda.

---

## 12. Anexo solo para ti (nunca frente al docente)

Levantar todo:

```powershell
docker compose -f compose.yml -f compose.mysql.yml -f compose.monitoring.yml -f compose.maintenance.yml up -d
```

Prueba de humo (153 verificaciones):

```powershell
.\scripts\smoke.ps1 -BaseUrl http://localhost:8089 -DbPort 3309
```

Apagar todo:

```powershell
docker compose -f compose.yml -f compose.mysql.yml -f compose.monitoring.yml -f compose.maintenance.yml down
```

> `demo-reset` **borra** la base y vuelve a sembrar datos. Úsalo solo si quieres
> volver al estado inicial, nunca antes de una demo.
