# Cuentas de desarrollo

Cuentas locales para probar cada perfil. **Solo entorno de desarrollo**: la clave es conocida y
debil (8 digitos), nunca debe existir en un despliegue real.

Todas las cuentas nuevas se crean con `scripts/usuario-dev.ps1`, que registra la cuenta por la API
(el backend hashea la clave) y asigna roles y perfil por SQL con las credenciales de `.env`.

## Cuentas actuales (clave `12345678`)

| Perfil | Correo | Roles | Pantallas | Notas |
|---|---|---|---|---|
| Superadministrador | `admin@canchadirecta.pe` | USER, OWNER, PLATFORM_ADMIN | Todo: publico, cuenta, `/panel`, `/recepcion`, `/admin` | Cuenta del `.env`; vision global, supervision, reportes y auditoria |
| Propietario | `propietario.dev@canchadirecta.pe` | USER, OWNER (validado) | `/panel` y sus secciones | Tiene sedes, canchas, reservas recibidas y liquidaciones |
| Operador de recepcion | `operador.dev@canchadirecta.pe` | USER, OPERADOR | `/recepcion` y sus secciones | Vinculado a la primera sede |
| Cliente real | `elvis.castillo.pe@gmail.com` | USER | Publico, cuenta (`/mi-resumen`, `/mis-reservas`, ...) | Cuenta real del autor; sirve para la demo de cliente |
| Cliente de prueba | `jorge.chavez@gmail.com` | USER | Publico, cuenta (`/mi-resumen`, `/mis-reservas`, ...) | Cuenta de cliente para pruebas |

## Cuentas demo (solo si ejecutas `demo-reset.ps1`)

Se recrean con `.\scripts\demo-reset.ps1 -Force`.

> `demo-reset.ps1 -Force` **borra la base**: las cuentas actuales (`admin@`, `*.dev@`,
> `elvis.castillo.pe@`, `jorge.chavez@`) desaparecen. Despues del reset hay que volver a crear
> las cuentas con `scripts/usuario-dev.ps1`.

| Perfil | Correo | Clave | Notas |
|---|---|---|---|
| Cliente | `cliente@canchadirecta.pe` | `DemoCancha2026` | Con reservas y favoritos sembrados |
| Propietario | `propietario@canchadirecta.pe` | `DemoCancha2026` | Con sedes, canchas, agenda y liquidaciones |
| Operador | `operador@canchadirecta.pe` | `DemoCancha2026` | Vinculado a la sede demo |

## Superadministrador del `.env`

`ADMIN_CORREO` / `ADMIN_PASSWORD` de `.env` corresponden a `admin@canchadirecta.pe`, el
administrador que crea `demo-reset.ps1`. `scripts/usuario-dev.ps1` no lo modifica ni lo imprime.
Si se cambia esa clave en `.env`, el siguiente `demo-reset.ps1 -Force` la vuelve a aplicar.

## Crear o actualizar una cuenta

```powershell
# Superadministrador
.\scripts\usuario-dev.ps1 -Correo admin@canchadirecta.pe

# Otros perfiles
.\scripts\usuario-dev.ps1 -Correo cliente2@canchadirecta.pe -Nombres Cliente -Rol USER
.\scripts\usuario-dev.ps1 -Correo propietario2@canchadirecta.pe -Nombres Propietario -Rol OWNER
.\scripts\usuario-dev.ps1 -Correo operador2@canchadirecta.pe -Nombres Operador -Rol OPERADOR
```

El script es idempotente: si la cuenta existe, verifica la clave y completa roles y perfil. Si la
clave no coincide se detiene sin tocar la cuenta (usar otro correo o recuperar la clave).
