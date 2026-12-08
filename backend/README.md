# DJ Requests — Backend

## Configuración inicial

### 1. Restablecer herramientas .NET
```cmd
cd C:\Users\juand\dj-requests\backend
dotnet tool restore --tool-manifest .config\dotnet-tools.json
```

### 2. Configurar User Secrets (desarrollo local)
Nunca se debe commitear la contraseña. Usar User Secrets:

```cmd
cd C:\Users\juand\dj-requests\backend\src\DjRequests.Api
dotnet user-secrets init
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=127.0.0.1;Port=5433;Database=dj_requests;Username=dj_admin;Password=TU_PASSWORD_AQUI"
```

- **Desde Docker (host postgres)**: `Host=postgres;Port=5432;Database=dj_requests;Username=dj_admin;Password=...`
- **Desde Windows/host local**: `Host=127.0.0.1;Port=5433;Database=dj_requests;Username=dj_admin;Password=...` (según compose.yaml)

ASP.NET Core **no** carga `.env` automáticamente. ConnectionStrings se leen desde User Secrets o variables de entorno.

### 3. Revisar migración y SQL
Las migraciones y su SQL de revisión ya fueron generados:
- Migraciones DJ: `backend/src/DjRequests.Api/Persistence/Migrations/`
- Migraciones admin: `backend/src/DjRequests.Api/Persistence/AdminMigrations/`
- SQL de revisión: `backend/artifacts/InitialCore.sql`, `backend/artifacts/SalaVersionConcurrencyToken.sql`, `backend/artifacts/AddDjProfiles.sql`, `backend/artifacts/AddSolicitudHighlight.sql`, `backend/artifacts/AddRoomDjMessage.sql`, `backend/artifacts/AddAdminIdentity.sql` y `backend/artifacts/AddAuditoriaAdmin.sql`

**Estado de las migraciones:**
- `20261006034357_InitialCore` **ya fue aplicada** a `dj_requests` localmente por el usuario (confirmación: `Done.`). No volver a aplicarla ni modificarla.
- `20261016003450_SalaVersionConcurrencyToken` y `20261108212801_AddDjProfiles` fueron generadas y, según confirmación del usuario, aplicadas localmente; este agente no las aplicó. `SalaVersionConcurrencyToken` es vacía (solo anota `version` como concurrency token y registra la migración).
- `AddSolicitudHighlight` y `AddRoomDjMessage` fueron generadas y **no aplicadas** a `dj_requests`; revisar sus SQL en `backend/artifacts/` antes de aplicarlas.
- `AddAdminIdentity` (contexto `AdminDbContext`, historial `__EFMigrationsHistory_Admin`) fue **generada pero no aplicada** a `dj_requests`. Revisar `backend/artifacts/AddAdminIdentity.sql` antes de aplicarla.
- `AddAuditoriaAdmin` (contexto `AdminDbContext`) fue **generada pero no aplicada** a `dj_requests`. Crea `auditoria_admin`; revisar `backend/artifacts/AddAuditoriaAdmin.sql` antes de aplicarla.
- `20261204225554_AddDataProtectionKeys` (contexto `DjRequestsDbContext`) fue **generada pero no aplicada** a `dj_requests`. Crea `data_protection_keys` para el key ring; no hay artefacto SQL separado. Revisar antes de aplicar. No hay seed, DDL duplicado en Docker ni migraciones automáticas al arrancar.

Aplicar las migraciones admin (cuando el usuario lo decida, tras revisar el SQL):
```cmd
cd C:\Users\juand\dj-requests\backend
dotnet ef database update --context AdminDbContext --project src\DjRequests.Api --startup-project src\DjRequests.Api
```

### 4. Aplicar migraciones futuras (si las hubiera)
```cmd
cd C:\Users\juand\dj-requests\backend\src\DjRequests.Api
dotnet ef database update
```

En un entorno nuevo, este paso lo realiza el usuario tras validar el SQL de revisión. No se ejecuta automáticamente al arrancar la API. **No** repetir este comando para `20261006034357_InitialCore`, que ya está aplicada.

### 5. Compilar
```cmd
cd C:\Users\juand\dj-requests
dotnet build backend\DjRequests.slnx --no-restore
```

### 6. Ejecutar tests (requiere Docker)
Las pruebas de integración usan Testcontainers con PostgreSQL 17 (bases desechables, una por test). **No** se ejecutan contra `dj_requests`.

```cmd
cd C:\Users\juand\dj-requests
dotnet test backend\DjRequests.slnx --no-build
```

**Si Docker no está disponible**: la fixture de tests no omite explícitamente; Testcontainers fallará al intentar inicializar el contenedor (sin falsificar aprobación). Ver resultado real.

### 7. Preparacion de despliegue beta

La guia completa esta en `../docs/DEPLOY_BETA.md`. Resumen:

- La imagen se construye desde el `Dockerfile` de la raiz; escucha en `http://0.0.0.0:10000` y usa una sola instancia.
- En produccion configurar `ConnectionStrings__DefaultConnection`, `Frontend__BaseUrl`, `DataProtection__ApplicationName=dj-requests`, `FileStorage__Provider=Supabase`, `Supabase__Url`, `Supabase__ServiceRoleKey`, `Supabase__StorageBucket=profile-photos` y `ForwardedHeaders__Enabled=true`. No commitear secretos.
- Data Protection persiste el key ring en `data_protection_keys` (migracion `AddDataProtectionKeys`, no aplicada automaticamente). El certificado es opcional; sin el, las claves quedan sin cifrar en la tabla.
- Aplicar migraciones de forma explicita con `dotnet run --project src\DjRequests.Api -- --migrate` o `dotnet ef database update --context ...`; nunca al arrancar.
- El procesamiento de fotos usa `SkiaSharp` 4.159.0 con `SkiaSharp.NativeAssets.Linux.NoDependencies` 4.159.0, licencia MIT. `dotnet publish -c Release` y la imagen Docker no requieren licencia comercial ni secretos de build.

### 8. Health endpoints
- `GET /health/live` — 200 OK (proceso vivo)
- `GET /health/ready` — Verifica conectividad DB (`SELECT 1`). Retorna 200 OK o 503 Service Unavailable. **No acredita** que el esquema esté aplicado.

### 9. SignalR para solicitudes del DJ
- Ruta: `/hubs/dj-rooms`; requiere bearer opaco de DJ y política `ActiveDj`.
- Métodos: `SubscribeRoom(Guid roomId)` y `UnsubscribeRoom()`. El nombre de grupo nunca procede del cliente.
- Evento: `RequestChanged({ roomId, requestId, version, kind })`, donde `kind` es `created`, `stateChanged` o `highlightChanged`.
- El token por query `access_token` se admite solo bajo la ruta del hub para WebSocket/SSE de navegador. No registrar URLs completas; desplegar con HTTPS.
- Orígenes: `Frontend:BaseUrl` y cada `Cors:AdditionalOrigins` se normalizan y aplican tanto a CORS como al `Origin` de WebSocket. No se usan comodines.
- `DjConnectionRevalidation:Enabled=true` e `IntervalSeconds=60` revalidan conexiones largas; la expiración del ticket también cierra la conexión. La suspensión aborta conexiones después del commit.
- Publicación best effort y post-commit: HTTP es la fuente de verdad. No hay entrega exactamente una vez, replay de eventos ni historial permanente.
- Despliegue actual: una instancia de API. Registro/grupos son locales al proceso; no hay Redis/backplane.
- Esta funcionalidad no requiere migración. Para las pruebas de transporte se usa `Microsoft.AspNetCore.SignalR.Client` 10.0.13 solo en el proyecto de tests.

## Auth Endpoints

### POST /api/auth/register
Registra un nuevo DJ.

**Request:**
```json
{
  "email": "dj@example.com",
  "password": "passphrase-de-12-chars-minimo",
  "artistName": "DJ Example"
}
```

**Validaciones:**
- Email: requerido, formato válido (EmailAddressAttribute), se hace trim, máximo 256 chars
- Password: requerido, mínimo 12 chars (sin requisitos de complejidad; lo valida Identity). No se hace trim
- ArtistName: requerido, máximo 100 chars, se hace trim

Los errores de validación de campo usan `ValidationProblemDetails` (`application/problem+json`) con claves de campo consistentes: `Email`, `ArtistName` y `Password` (en login) o `RefreshToken` (en refresh).

**Response 201:**
```json
{
  "id": "guid",
  "email": "dj@example.com",
  "artistName": "DJ Example",
  "createdAt": "2026-10-12T10:00:00Z"
}
```

**Errores:**
- 400: Datos inválidos (`ValidationProblemDetails`)
- 409: Email ya registrado (case-insensitive), cuerpo `ProblemDetails` con `application/problem+json` (solo violación de unicidad de email; otras violaciones de integridad no se traducen a 409)
- 429: Rate limit excedido (5/min por IP del cliente)

---

### POST /api/auth/login
Inicia sesión y obtiene tokens.

**Request:**
```json
{
  "email": "dj@example.com",
  "password": "passphrase-de-12-chars-minimo"
}
```

**Response 200:**
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "tokenType": "Bearer",
  "expiresIn": 900
}
```

- Access token: 15 min (900 seg)
- Refresh token: 7 días
- Usa tokens bearer opacos nativos de ASP.NET Core Identity

**Errores:**
- 400: Datos inválidos (`ValidationProblemDetails`; email con formato inválido o password vacío)
- 401: Credenciales inválidas, bloqueo por intentos fallidos o cuenta suspendida (mensaje genérico idéntico en todos los casos)
- 429: Rate limit excedido (10/min por IP del cliente)

---

### POST /api/auth/refresh
Renueva el par de tokens.

**Request:**
```json
{
  "refreshToken": "eyJ..."
}
```

**Response 200:** Igual que login.

**Limitaciones documentadas:**
- No implementa rotación de un solo uso: el refresh token anterior puede seguir siendo válido hasta su expiración
- No hay revocación individual ni sesiones por dispositivo
- Valida security stamp: si cambia, el refresh es rechazado

**Errores:**
- 400: `refreshToken` vacío o ausente (`ValidationProblemDetails`, clave `RefreshToken`)
- 401: Token inválido, manipulado, expirado, security stamp cambiado o usuario suspendido (nunca 500)
- 429: Rate limit excedido (20/min por IP del cliente)

---

### GET /api/auth/me
Obtiene el perfil del DJ autenticado.

**Headers:**
```
Authorization: Bearer <accessToken>
```

**Response 200:**
```json
{
  "id": "guid",
  "email": "dj@example.com",
  "artistName": "DJ Example"
}
```

**Errores:**
- 401: Sin token, token inválido o expirado (cuerpo ProblemDetails `application/problem+json`; el challenge conserva `WWW-Authenticate`)
- 403: Cuenta suspendida (aunque el token no haya expirado; también ProblemDetails)

---

### DELETE /api/auth/account
Elimina la cuenta del DJ autenticado, su perfil, su foto, sus playlists y todas sus salas. La base de datos borra en cascada sesiones, solicitudes y playlist canciones; el archivo de foto se elimina después de confirmar la transacción. Los registros de `AuditoriaAdmin` no tienen FK al DJ y se conservan.

**Headers:**
```
Authorization: Bearer <accessToken>
```

**Request:**
```json
{
  "password": "contraseña actual"
}
```

**Response 204:** Sin cuerpo. SignalR desconecta las conexiones del DJ si el registro está disponible en memoria.

**Errores:**
- 400: `password` vacío (`ValidationProblemDetails`, clave `Password`) o contraseña incorrecta (misma clave, mensaje "La contrasena no es correcta.")
- 401: Sin token, token inválido, usuario inexistente o cuenta bloqueada por intentos fallidos (ProblemDetails)
- 403: Cuenta suspendida (ProblemDetails)
- 429: Rate limit excedido (5/min por IP del cliente)

La verificación de contraseña usa el lockout de Identity antes de abrir la transacción; la eliminación bloquea la fila del DJ con `SELECT ... FOR UPDATE` para evitar carreras con otras operaciones. Si el borrado del archivo falla, la cuenta ya está eliminada y se registra una advertencia sin exponer la ruta.

---

### Configuración de Autenticación

**Identity Options:**
- Password mínimo: 12 caracteres
- Sin requisitos de complejidad (dígitos, mayúsculas, símbolos)
- Lockout: 5 intentos fallidos -> 15 min de bloqueo. En .NET 10, al activarse el bloqueo `UserManager.AccessFailedAsync` reinicia `AccessFailedCount` a 0 y el estado queda en `LockoutEnd`
- Email único normalizado (case-insensitive)

**Token Options:**
- Access token: 15 minutos
- Refresh token: 7 días
- Tokens bearer opacos nativos (no JWT)
- `BearerTokenOptions.TimeProvider` se enlaza al `TimeProvider` de DI (en producción, `TimeProvider.System`)

**Rate Limits (configurables en appsettings.json):**
```json
"AuthRateLimits": {
  "RegisterPermitLimit": 5,
  "LoginPermitLimit": 10,
  "RefreshPermitLimit": 20,
  "DeleteAccountPermitLimit": 5,
  "WindowMinutes": 1
}
```

**Partición de los límites:** las políticas particionan con `RateLimitPartition.GetFixedWindowLimiter` usando `HttpContext.Connection.RemoteIpAddress` como clave:
- Es la dirección del cliente **conectado directamente**. Detrás de un proxy o balanceador será la IP de dicho intermediario, salvo que se configure explícitamente `ForwardedHeadersMiddleware` con sus `KnownProxies`/`KnownNetworks` y `ForwardLimit`; un despliegue detrás de proxy requiere esa configuración explícita para limitar por IP real.
- No se lee `X-Forwarded-For` directamente y no se confía en proxies arbitrarios: una cabecera `X-Forwarded-For` enviada por el cliente no altera la partición.
- Si `RemoteIpAddress` es `null`, se usa la partición compartida `"unknown"`, que **también tiene límite** (no es vía de evasión).
- El límite por IP es independiente del bloqueo por cuenta de Identity (5 intentos fallidos → 15 min), que sigue aplicándose por usuario.

**Respuesta 429:** cuerpo `ProblemDetails` con `Content-Type: application/problem+json` y cabecera `Retry-After` (segundos hasta la siguiente ventana), emitidos por `OnRejected`.

**Respuestas 401/403 sin cuerpo:** un middleware en `Program.cs` las completa con `ProblemDetails` RFC 9457 (`application/problem+json`) vía `IProblemDetailsService`, sin sobrescribir respuestas que ya lleven cuerpo. El challenge bearer añade `WWW-Authenticate`.

**Política ActiveDj:** Requiere DJ con `Estado = "activo"` en endpoints protegidos. Los schemes por defecto (authenticate/challenge/forbid) apuntan al scheme bearer.

---

### Data Protection Keys
Las claves de Data Protection (para firmar tokens) deben persistirse en volumen en producción. **No commitear claves a Git.**

En Docker: montar volumen en `/root/.aspnet/DataProtection-Keys` o configurar `PersistKeysToFileSystem`.

---

### Pendientes (fuera de esta tarea)
- Verificación de email (confirmación de registro)
- Recuperación de contrasena
- Logout y gestión de sesiones por dispositivo
- Revocación individual de refresh tokens

## Admin Auth Endpoints

Base de autenticación administrativa, separada de DJs e invitados. No hay registro público de administradores. Requiere la migración `AddAdminIdentity` aplicada.

### Alta de administrador (procedimiento interno)
```cmd
cd C:\Users\juand\dj-requests
dotnet run --project backend/src/DjRequests.Api -- --provision-admin
```
Solicita nombre, correo y contrasena dos veces; la contrasena no se muestra en pantalla ni se pasa como argumento. La contrasena sigue la política vigente de Identity: mínimo 12 caracteres, sin requisitos de complejidad. No crear cuentas mediante seed de migración.

### POST /api/admin/auth/login
Request: `{ "email": "admin@example.com", "password": "passphrase-de-12-chars-minimo" }`.

Response 200: mismo formato que login DJ (`accessToken`, `refreshToken`, `tokenType`, `expiresIn`). Access 15 min; refresh 8 h. Todas las respuestas llevan `Cache-Control: no-store`. Errores: 400 validación, 401 credenciales/cuenta inactiva/bloqueo, 429 rate limit.

### POST /api/admin/auth/refresh
Request: `{ "refreshToken": "..." }`. Response 200 igual que login. Valida expiración del refresh y security stamp; Cambiar la contrasena u otras operaciones que renueven el stamp invalidan tokens emitidos. No hay rotación de un solo uso ni revocación individual. Errores: 400, 401, 429.

### GET /api/admin/auth/me
Requiere `Authorization: Bearer <accessToken>` del esquema `AdminBearer` y la política `ActiveAdmin`, que comprueba cuenta existente, `activo = true` y security stamp. Response 200:
```json
{
  "id": "guid",
  "name": "Admin Example",
  "email": "admin@example.com"
}
```
Errores: 401 token ausente/inválido/expirado, 403 cuenta inactiva o stamp cambiado. Los tokens DJ no sirven aquí y los tokens admin no sirven en `/api/auth/*`.

### Configuración admin
Los tokens usan propósitos de Data Protection distintos de los tokens DJ. No se comparten claves de cifrado de access/refresh entre ambos esquemas. Rate limits configurables:
```json
"AdminAuthRateLimits": {
  "LoginPermitLimit": 10,
  "RefreshPermitLimit": 20,
  "WindowMinutes": 1
}
```
Partición por IP del cliente, igual que las políticas DJ. Pendiente: segundo factor, panel de escritura, revocación centralizada y persistencia de claves en producción.

## Admin DJ Endpoints

Requieren `Authorization: Bearer <accessToken>` del esquema `AdminBearer` y la política `ActiveAdmin`. Todas las respuestas llevan `Cache-Control: no-store`; los DTO son explícitos y nunca devuelven entidades de Identity ni hashes/tokens. Requiere las migraciones `AddAdminIdentity` y `AddAuditoriaAdmin` aplicadas.

### GET /api/admin/djs
Query opcional: `page` (por defecto 1), `pageSize` (por defecto 20), `search` y `estado`. Respuesta paginada con DTOs de DJ administrativo. Búsqueda por correo/correo normalizado; `Trim` de espacios exteriores y literalidad de `%`, `_` y `\`. Errores: 400 validación, 401/403 autenticación o política, 429 rate limit.

### GET /api/admin/djs/{id}
Devuelve el DTO administrativo del DJ. 404 si no existe; 401/403 según autenticación/política.

### PATCH /api/admin/djs/{id}/state
Request:
```json
{
  "estado": "suspendido",
  "expectedEstado": "activo"
}
```
Ambos campos son obligatorios; se normalizan con `Trim` y minúsculas; solo se aceptan `activo` y `suspendido`. Response 200:
```json
{
  "id": "guid",
  "estado": "suspendido"
}
```
Reglas: DJ inexistente → 404; `expectedEstado` distinto del estado real → 409 sin cambios; estado real igual a `expectedEstado` y a `estado` → 200 sin cambios ni auditoría duplicada. `expectedEstado` detecta conflictos de estado, pero no todos los cambios intermedios.

Suspender renueva el security stamp, revoca sesiones de invitado y registra `DJ_Suspendido`; reactivar registra `DJ_Reactivado`. Tras suspender, el DJ no puede iniciar sesión, refrescar tokens ni usar rutas `ActiveDj`; los tokens emitidos antes no se revalidan al reactivar. Las sesiones de invitado revocadas siguen revocadas y crear una sesión con DJ suspendido devuelve 404. No se borran cuentas, salas, solicitudes ni playlists, y no se cambia `purge_at`/`ends_at`.

Operación atómica: una sola conexión Npgsql y transacción compartida entre `DjRequestsDbContext` y un `AdminDbContext` ad hoc; bloqueo DJ → salas y revalidación bajo bloqueo. Auditoría con administrador autenticado y `TimeProvider`, sin payload libre ni datos sensibles. No hay endpoint de consulta ni limpieza de auditoría; retención pendiente.

## Rooms Endpoints

Todos los endpoints de salas están bajo `/api/rooms`, requieren autenticación bearer (`Authorization: Bearer <accessToken>`) y la política `ActiveDj` (cuenta con `estado = "activo"`). Sin token → 401; cuenta suspendida → 403. Los errores de validación usan `ValidationProblemDetails`; los conflictos y no encontrados usan `ProblemDetails` (`application/problem+json`).

**Endpoints:** `POST /api/rooms`, `GET /api/rooms`, `GET /api/rooms/{id}`, `PUT /api/rooms/{id}`, `PATCH /api/rooms/{id}/state`, `PATCH /api/rooms/{id}/message`.

### Contrato de fechas (startsAt, endsAt)

`startsAt` y `endsAt` son **ISO 8601 con offset explícito obligatorio**: terminan en `Z` (UTC) o llevan offset numérico `±HH:mm` / `±HHmm`. El parser es estricto (`TryParseExact`): exige fecha y hora completas con offset; no acepta texto extra ni formatos parciales.

| Entrada | Resultado |
|---|---|
| `2026-11-13T21:00:00-06:00` | válido |
| `2026-11-14T03:00:00Z` | válido; mismo instante que el anterior |
| `2026-11-13T21:00:00` | **400** — sin offset explícito |
| `2026-11-13` | **400** — sin hora ni offset |
| `2026-11-13T21:00:00-06:00 basura` | **400** — texto extra |
| fecha inválida | 400 |
| omitida o null | 400 |

- El offset determina el **instante**; se normaliza a UTC al persistir (`DateTimeOffset` en entidades y respuestas).
- `timezone` determina cómo se **presenta** ese instante al usuario; no se exige coincidencia con el offset recibido (una fecha en `Z` es válida para un evento en `America/Mexico_City`).
- El parsing es estricto en los endpoints; no se usa la zona local del servidor.
- Se conservan las validaciones de orden (`endsAt > startsAt`), caducidad (`endsAt > now`) y desbordamiento de `purgeAt` (pre-validación: `endsAt` no puede superar `DateTimeOffset.MaxValue - 168h`).

### POST /api/rooms
Crea una sala para el DJ autenticado.

**Request:**
```json
{
  "name": "Mi Fiesta",
  "startsAt": "2026-12-01T20:00:00-06:00",
  "endsAt": "2026-12-02T02:00:00-06:00",
  "timezone": "America/Mexico_City"
}
```

- `name`: obligatorio, 1–120 chars tras trim (no puede quedar vacío).
- `startsAt` / `endsAt`: obligatorios, ISO 8601 con offset explícito (ver contrato de fechas arriba). `endsAt` debe ser mayor que `startsAt` y posterior al momento actual.
- `timezone`: identificador IANA (validado con `TimeZoneInfo.TryConvertIanaIdToWindowsId`; se rechazan IDs Windows y desconocidos). **Omitido** → default `America/Mexico_City`; **vacío o inválido** → 400. Nunca hay fallback silencioso a UTC.

**Response 201** (`Location: /api/rooms/{id}`): todos los campos de la sala, con valores asignados por servidor:
- `id` y `codigo` generados por servidor (código de 10 caracteres de `[A-HJ-NP-Z2-9]`, sin I/O/0/1, generador criptográfico). Las colisiones del índice único `IX_salas_codigo` se detectan por SQLSTATE `23505` en `SaveChangesAsync` y se reintentan con un código nuevo (hasta 5 intentos); no se preconsultan códigos con `AnyAsync`.
- `estado`: `"abierta"`; `version`: `1`; `maxSolicitudesSesion`: 10; `maxPlaylistsSesion`: 2; `intervaloEnvioSegundos`: 30.
- `purgeAt`: `endsAt + 168 horas` exactas.
- `hasEnded` / `canReceiveRequests`: indicadores calculados con el servidor.
- `inviteUrl`: `{Frontend:BaseUrl}/join/{codigo}` (la base URL es configuración, no se deriva del header Host).

Campos extra enviados por el cliente (`id`, `codigo`, `estado`, `djId`, `version`, `purgeAt`, etc.) se **ignoran**: nunca controlan valores de servidor.

**Errores:** 400 (`ValidationProblemDetails`, claves `Name`, `StartsAt`, `EndsAt`, `Timezone`); 409 si no se puede generar código único tras 5 intentos.

### GET /api/rooms?page=1&pageSize=20
Lista las salas del DJ autenticado, excluyendo las purgadas (`purge_at > now`). Orden: `created_at` descendente. `page >= 1`; `pageSize` entre 1 y 100 (fuera de rango → 400).

### GET /api/rooms/{id}
Detalle de una sala propia, no purgada (`purge_at > now`). Sala ajena o purgada → 404 (mismo detalle, sin filtrar existencia). Después del fin pero antes de purge: 200 con `hasEnded: true`.

### PUT /api/rooms/{id}
Reprograma una sala. **Sin actualizaciones parciales**: requiere **todos** los campos (`timezone` puede omitirse; ver abajo).

**Request:**
```json
{
  "version": 1,
  "name": "Sala Renombrada",
  "startsAt": "2026-12-01T21:00:00-06:00",
  "endsAt": "2026-12-02T03:00:00-06:00",
  "timezone": "Europe/Madrid"
}
```

- `version`: obligatoria y debe ser un **entero positivo** (omitida, `0` o negativa → 400); positiva pero obsoleta → 409.
- `timezone`: **omitida** → default `America/Mexico_City` (misma regla que POST); **vacía o inválida** → 400.
- `startsAt` / `endsAt` siguen el contrato de fechas (offset explícito obligatorio, parser estricto).
- `purgeAt` se recalcula como `endsAt + 168h` (con pre-validación de desbordamiento).
- `codigo`, `estado` y columnas de límites no cambian.

**Concurrencia:** transacción explícita + bloqueo de fila `SELECT ... FOR UPDATE`; tras adquirir el bloqueo se toma la hora actual (`now` post-lock) como única fuente de verdad y se revalidan: propiedad, `purgeAt` (→404), `endsAt` persistido (→409), versión (→409), y que el **nuevo** `endsAt` sea posterior a `now` (→400). `version` distinta a la actual → 409. Dos PUT con la misma versión: exactamente uno 200 y otro 409, sin pérdida de datos.

**Errores:** 400 (validaciones); 404 (sala ajena/purgada); 409 (versión obsoleta, evento ya finalizado — `now >= endsAt`, o colisión de concurrencia).

### PATCH /api/rooms/{id}/state
Cambia el estado de una sala propia.

**Request:**
```json
{ "state": "pausada", "version": 1 }
```

- `state` permitido: `abierta`, `pausada`, `cerrada`. Transiciones entre estos tres estados permitidas antes del fin del evento; después del fin → 409.
- `version`: obligatoria y debe ser un **entero positivo** (omitida, `0` o negativa → 400); positiva pero obsoleta → 409.
- Mismo estado con versión válida → 200 con el estado actual **sin** incrementar `version`.
- Cambio de estado incrementa `version` y `updatedAt`; conserva fechas y `purgeAt`.
- Mismo mecanismo de transacción + `FOR UPDATE` y revalidación que PUT. Versión obsoleta → 409.

### PATCH /api/rooms/{id}/message
Publica, edita o quita el mensaje visible para los invitados de una sala propia.

**Request:**
```json
{ "message": "Última hora: cerramos a las 2:00.\n¡Gracias por venir!", "version": 3 }
```

- `message`: obligatorio como propiedad. Texto de hasta 300 unidades UTF-16 después de normalizar `CRLF`/`CR` a `LF` y `Trim()`; vacío o solo espacios se guarda como `null`. `null` explícito quita el mensaje. Propiedad omitida o tipo distinto de texto/null → 400.
- `version`: obligatoria y entero positivo; obsoleta → 409.
- Sala ajena, inexistente o purgada → 404. Se permite editar después de `endsAt` mientras `purgeAt > now`.
- Mismo valor con versión válida → 200 sin incrementar `version` ni `updatedAt`. Un cambio real incrementa `version` una vez.
- Respuesta 200: `RoomResponse` actualizado, incluido `djMessage`. Éxito y errores usan `Cache-Control: no-store`.
- `PUT /api/rooms/{id}` y `PATCH /api/rooms/{id}/state` conservan el mensaje actual.

### Configuración Frontend (inviteUrl)
```json
"Frontend": {
  "BaseUrl": "https://localhost:3000"
}
```
- `appsettings.json`: `https://localhost:3000` es un placeholder seguro, no una URL pública operativa. Antes de publicar se debe sobrescribir con `Frontend__BaseUrl=https://<dominio-publico>` sin inventar ni commitear un dominio.
- `appsettings.Development.json`: `http://localhost:4200` (solo desarrollo). La demo HTTP por IPv4 privada mantiene `Frontend:AllowHttpLan=true` según `docs/DEMO_LAN.md`.
- No se deriva del header Host. El backend devuelve una sola `inviteUrl`; la app móvil usa ese mismo valor para QR, compartir, copiar y fallback manual.
- **Validación al arrancar** (`IValidateOptions` + `ValidateOnStart`): la URL debe ser absoluta, sin credenciales, query ni fragmento; HTTPS obligatorio fuera de Development; HTTP solo en localhost/loopback durante Development. Configuración inválida → fallo claro al iniciar (la API no sirve peticiones).
- Al pasar a un dominio HTTPS, actualizar también la configuración efectiva de despliegue y comprobar CORS/WebSocket, `/join/{codigo}`, Web Share y Clipboard en el origen público. No cambiar la URL LAN mientras siga siendo una demo local.
- La zona horaria predeterminada `America/Mexico_City` se verifica al iniciar; si no está disponible en el sistema, la API no arranca.

### Límites de sesión (asignados por servidor)
| Columna | Valor |
|---|---|
| max_solicitudes_sesion | 10 |
| max_playlists_sesion | 2 |
| intervalo_envio_segundos | 30 |

No son editables vía API en esta tarea.

---

## Guests Endpoints

Los endpoints de invitados están bajo `/api/guest`. **No requieren autenticación bearer**: el invitado se identifica con un token temporal en la cabecera `X-Guest-Token`. Los invitados no tienen cuenta ni contraseña.

**Endpoints:** `POST /api/guest-sessions`, `GET /api/guest/rooms/{roomId}`.

### POST /api/guest-sessions
Crea una sesión temporal de invitado a partir del código de la sala.

**Request:**
```json
{ "code": "ABCD2FGHJK" }
```

- `code`: obligatorio. Tras `Trim()` y `ToUpperInvariant()` debe tener exactamente 10 caracteres de `[A-HJ-NP-Z2-9]` (sin I, O, 0 ni 1). Formato inválido → 400 (`ValidationProblemDetails`, clave `Code`). Campos extra del cliente (`guestToken`, `expiresAt`, etc.) se **ignoran**.

**Response 201** (`Location: /api/guest/rooms/{roomId}`):
```json
{
  "guestToken": "…43 chars base64url…",
  "expiresAt": "2026-12-02T08:00:00Z",
  "room": { "id": "guid", "name": "Sala Test", "state": "abierta", "canReceiveRequests": true,
            "maxSolicitudesSesion": 10, "maxPlaylistsSesion": 2, "intervaloEnvioSegundos": 30, … }
}
```

- `guestToken`: 32 bytes aleatorios (`RandomNumberGenerator`) en Base64URL sin padding (43 chars). Es la **única** credencial entregada al invitado; **solo se persiste su hash SHA-256** (`token_hash`, hex 64). El token original no se guarda.
- `expiresAt`: se fija al crear como `EndsAt` de la sala y **no** cambia al reprogramar la sala. El efectivo es `min(expiresAt, endsAt actual)`.
- Transacción con `SELECT ... FOR UPDATE` sobre la sala; `now` post-lock revalida: DJ activo, `purgeAt`, `endsAt` y estado `abierta`. Colisiones del índice único `IX_sesiones_invitado_token_hash` se detectan por SQLSTATE `23505` y se reintentan (hasta 5 intentos); sin preconsulta `AnyAsync`.

**Errores:**
- 400: código con formato inválido.
- 404: sala inexistente, finalizada (`endsAt <= now`), purgada (`purgeAt <= now`) o DJ suspendido.
- 409: sala `pausada` o `cerrada`; o token no único tras 5 intentos.
- 429: rate limit `guest-create` (60/min por IP).

### GET /api/guest/rooms/{roomId}
Devuelve el estado mínimo de la sala para el invitado.

**Headers:**
```
X-Guest-Token: <guestToken>
```

**Response 200:**
```json
{
  "room": { "id": "guid", "name": "Sala Test", "state": "abierta", "djMessage": "Última hora: cerramos a las 2:00.", "canReceiveRequests": false, … },
  "expiresAt": "2026-12-02T08:00:00Z"
}
```

- `djMessage` es `null` o texto plano del DJ; los invitados lo reciben solo desde su sala y no pueden modificarlo.
- `canReceiveRequests` es `false` si la sala está `pausada`/`cerrada` (una sala pausada sigue siendo legible, solo deja de recibir).
- `expiresAt` = `min(session.ExpiresAt, sala.EndsAt)`.

**Validación y códigos de estado** (el backend revalida en cada petición; nunca se confía en el token):
- 401: token ausente, mal formado (longitud ≠ 43 o Base64 inválido), desconocido, revocado (`revoked_at`) o expirado (`now >= expires_at`).
- 404: sala inexistente, **token de otra sala**, sala finalizada (`now >= endsAt`) o purgada, o DJ suspendido. El detalle es genérico y no revela la sala destino.

**Orden de precedencia** (definido en `GuestSessionService`): se comprueba pertenencia a la sala antes de revocación/expiración; entre sesión expirada (401) y sala finalizada (404), la expiración de la sesión tiene prioridad. Esto permite que al **acortar** el evento (sala finalizada con sesión aún vigente) se responda 404, y al **extender** el evento el `expiresAt` del invitado no se alarga.

### Validación previa al rate limiter (middleware)

`UseGuestSessionValidation` se ejecuta **antes** de `UseRateLimiter` y **no** escribe `HttpContext.User` ni corta la respuesta con errores de autenticación. Su único efecto es poblar `HttpContext.Items["GuestRateLimitPartition"]` para la política `guest-get`:
- Sesión válida → clave `session:{salaId}:{sesionId}`.
- Sesión inválida (ausente, malformada, desconocida o de otra sala) → `RemoteIpAddress` con fallback `"unknown"`.

La validación de la credencial se consulta **antes** de aplicar el límite, de modo que los intentos inválidos también consumen cuota (por IP). `X-Forwarded-For` no se lee y no altera la partición; se usa `Connection.RemoteIpAddress`. No se persiste IP ni se loggea `X-Guest-Token`.

### Rate Limits de invitados (configurables)
```json
"GuestRateLimits": {
  "PostPermitLimit": 60,
  "GetPermitLimit": 120,
  "WindowMinutes": 1
}
```

- `guest-create` (POST): 60/min por IP. `guest-get` (GET): 120/min por sesión (o por IP si la credencial es inválida). Ventana fija, `QueueLimit = 0`.
- 429 con cuerpo `ProblemDetails` (`application/problem+json`) y `Retry-After`.
- Límite declarativo con `RequireRateLimiting(...)` en cada endpoint; no se mezcla con contadores manuales.

### Seguridad y privacidad
- Solo se persiste `token_hash` (SHA-256 en hex); la tabla `sesiones_invitado` no guarda el token original.
- `Cache-Control: no-store` en respuestas de invitado; no se sirve audio ni previews.
- El token de invitado **no** autentica endpoints de DJ (protegidos por bearer + `ActiveDj`), y un bearer de DJ **no** sustituye `X-Guest-Token`.
- Una sesión pertenece a exactamente una sala; el endpoint no permite cruzar salas (404 sin revelar destino).

---

## Playlists Endpoints
Módulo `Modules/Playlists`. Usa la validación compartida de token de invitado (`GuestTokenValidation`) con la misma precedencia 401/404 y `Cache-Control: no-store` que los endpoints de invitado. `GET` bajo la ruta de invitado no existe (405): las playlists solo las ve el DJ propietario.

### POST /api/guest/rooms/{roomId}/playlists
Crea una playlist de la sesión del invitado (requiere `X-Guest-Token` y política `guest-create`).

```json
{
  "nombre": "Mi mezcla (opcional, hasta 200 caracteres)",
  "enlace": "https://open.example.com/playlist/abc",
  "idempotencyKey": "3fa85f64-5717-4562-b3fc-2c963f66afa6"
}
```

- **201 Created** con `PlaylistResponse`: `{ "id", "nombre", "enlace", "createdAt" }` (sin sesión, sala ni clave).
- **200 OK**: mismo payload de idempotencia reenviado sin cambios (no consume cuota ni intervalo).
- **400**: `enlace` ausente, vacía, >2048, no absoluta, sin host o con credenciales; `nombre` >200; `idempotencyKey` ausente/inválido.
- **401**: token ausente, malformado, desconocido, revocado o expirado. **404**: sala ajena/finalizada/purgada o token de otra sala.
- **409**: `enlace` de una sala en estado distinto de `abierta`, o clave repetida con payload diferente.
- **429** con `Retry-After`: cuota `max_playlists_sesion` (default 2) alcanzada (título "Límite de playlists alcanzado") o intervalo `intervalo_envio_segundos` desde el último envío de **cualquier contenido** de esa sesión (título "Demasiadas solicitudes"). El límite se aplica de forma atómica bloqueando en orden sala→sesión y revalidando tras el bloqueo; en concurrencia exacta, 1×201 + 1×429.

### GET /api/rooms/{roomId}/playlists?page=1&pageSize=20
Listado paginado de playlists de la sala para su DJ (bearer + política `ActiveDj`).

- **200 OK** con `PlaylistPageResponse`: `{ "items": [...], "page", "pageSize", "totalCount", "hasMore" }`; orden `createdAt` descendente (`created_at`, `id`), `pageSize` 1–100.
- **404**: sala inexistente, **de otro DJ** o ya purgada (`purge_at <= now`); dentro de la ventana de retención (tras `ends_at` y antes de `purge_at`) la sala sigue consultable.
- **401/403**: sin token o sin política `ActiveDj`.

---

## Requests Endpoints del DJ

### GET /api/rooms/{roomId}/requests

Listado privado paginado para el DJ propietario, protegido por bearer y `ActiveDj`. Parámetros opcionales:

- `page` (default 1) y `pageSize` (default 20, máximo 100).
- `search`: se aplica `Trim`; vacío no filtra; máximo 100 caracteres. Coincidencia parcial sin distinguir mayúsculas sobre nombre de canción o artista. `%`, `_` y `\\` son texto literal, no comodines.
- `estado`: `pendiente`, `aceptada`, `reproducida` o `rechazada`, normalizado con `Trim` y minúsculas. Un estado desconocido devuelve `400 ValidationProblemDetails` con clave `estado`.
- `generoId`: filtro exacto preexistente por género de la solicitud.
- `highlightedOnly=true`: limita a solicitudes con `isHighlighted=true`; se combina con los demás filtros.

Los filtros se combinan en PostgreSQL antes de contar y paginar. Orden estable: `created_at DESC, id`; la respuesta conserva `{ items, page, pageSize, totalCount, hasMore }`. Una sala inexistente, ajena o purgada devuelve 404. Una sala finalizada todavía puede consultarse durante su ventana de retención. Este contrato no modifica `GET /api/guest/rooms/{roomId}/requests` ni las playlists. `SolicitudResponse` incluye `isHighlighted`; las respuestas de invitado (`GuestSolicitudResponse`/`GuestSolicitudPageResponse`) no lo incluyen.

Ejemplo:

```http
GET /api/rooms/{roomId}/requests?page=1&pageSize=20&search=bailando&estado=aceptada
Authorization: Bearer <accessToken>
```

### PATCH /api/rooms/{roomId}/requests/{solicitudId}/highlight

Marca o desmarca una solicitud como destacada. Requiere bearer y política `ActiveDj`; solo el DJ propietario puede operar sobre solicitudes de su sala.

```json
{
  "isHighlighted": true,
  "version": 3
}
```

- **200 OK** con `SolicitudResponse` actualizado. `isHighlighted` y `version` son obligatorios; un valor repetido con la versión actual devuelve 200 sin cambiar `version` ni `updatedAt`.
- **400**: `isHighlighted` ausente o de tipo incorrecto, `version` ausente o no positiva.
- **404**: sala inexistente, ajena o purgada; solicitud inexistente, ajena o purgada.
- **409**: `version` distinta de la actual (conflicto de concurrencia); no se reintenta la escritura automáticamente.
- **401/403**: sin token o sin política `ActiveDj`.
- Éxito y errores responden `Cache-Control: no-store`. La operación bloquea sala→solicitud y revalida la retención tras los bloqueos; no altera cuotas, estados, preferencias de género ni el listado de invitados.

---

## Retención de salas
El worker `RetentionWorker` borra físicamente las salas vencidas y su contenido temporal (sesiones, solicitudes y playlists) mediante las cascadas existentes. **No se ejecuta contra `dj_requests` en las pruebas**; las suites usan bases desechables de Testcontainers.

Configuración (`appsettings.json` o variables de entorno `Retention__*`):

| Clave | Por defecto | Descripción |
|---|---|---|
| `Retention:Enabled` | `false` | Habilita el worker. **Activarlo es irreversible**: borra filas de salas con `purge_at <= now`. |
| `Retention:IntervalMinutes` | `15` | Espera entre pasadas (> 0). |
| `Retention:BatchSize` | `100` | Salas por lote (1–1000). Se drenan lotes completos por pasada. |

- La configuración se valida al arranque (`ValidateOnStart`); valores fuera de rango impiden que la API sirva peticiones.
- La API bloquea el acceso a la sala al llegar `purge_at` aunque el worker esté deshabilitado o caído.
- El worker no hace reintentos en bucle: un fallo se registra y espera al siguiente intervalo.

---

## Notas
- EF Core Migrations es la fuente ejecutable del esquema. No se duplica DDL en scripts de init de Docker.
- `EnsureCreated` **no** se utiliza. Migraciones solo manuales.
- DTOs explícitos (no se devuelven entidades EF directamente) — aplicar en endpoints futuros.
- Tablas Identity: `djs`, `roles`, `user_claims`, `user_logins`, `user_tokens`, `role_claims`, `user_roles` con columnas estándar (`Id`, `NormalizedEmail`, etc.). Se distingue entre pruebas de esquema (restricciones, índices, FKs, checks) y funciones pendientes (servicios como cálculo de purge_at, reprogramación, limpieza, etc.).
- No se muestran secretos en logs/respuestas. `.env` es local, `.env.example` solo placeholders.
- Versiones fijadas: EF Core 10.0.12, Npgsql 10.0.3, Identity EF 10.0.12, Testcontainers 4.15.0.
