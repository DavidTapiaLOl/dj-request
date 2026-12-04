# DJ Requests — preparación de la beta pública

## Estado

Preparación local completada en código y configuración. **No se ha desplegado nada**, no se han aplicado migraciones a bases reales y no se ha contratado ningún servicio. Render, Supabase, Cloudflare y un Android físico siguen sin verificarse.

El procesamiento de fotos usa `SkiaSharp` 4.159.0 (MIT) con `SkiaSharp.NativeAssets.Linux.NoDependencies`; `dotnet publish -c Release` y la imagen Docker no requieren licencia comercial ni secretos de build.

## Topología objetivo

| Pieza | Servicio | Notas |
|---|---|---|
| API ASP.NET Core | Render Web Service con Docker | Una sola instancia, puerto 10000, HTTPS delante. |
| PostgreSQL 17 | Supabase Postgres | Conexión directa o pooler de sesión; TLS validado. |
| Fotos procesadas | Supabase Storage, bucket privado | Solo el backend usa `service_role`. |
| Web Angular de invitados | Cloudflare Pages | SPA con `_redirects`; API por configuración runtime. |
| App Expo | Expo Go / build Android posterior | `EXPO_PUBLIC_API_URL` apunta a la API pública. |
| Data Protection | Tabla `data_protection_keys` en PostgreSQL | Identidad de aplicación estable; certificado opcional. |

No hay Redis, backplane de SignalR, microservicios, Supabase Auth ni migraciones automáticas al arrancar.

## Requisitos previos

- Repositorio con la rama que se vaya a publicar y los cambios revisados.
- Cuenta de Render, proyecto de Supabase y cuenta de Cloudflare Pages.
- Un dominio o subdominio para la API y otro para la web, con HTTPS.
- Docker local para construir la imagen; Render construye desde el `Dockerfile` de la raíz.
- `dotnet ef` restaurado con `dotnet tool restore --tool-manifest backend\.config\dotnet-tools.json`.

No crear cuentas ni servicios desde una tarea de código. No commitear `.env`, cadenas de conexión, claves de servicio ni contraseñas.

## Variables de entorno

Configurar en Render (API) y Cloudflare Pages (web). Los valores entre `<>` son placeholders; nunca documentar los reales.

### API en Render

| Variable | Obligatoria | Valor / uso |
|---|---|---|
| `ASPNETCORE_ENVIRONMENT` | Sí | `Production` |
| `ConnectionStrings__DefaultConnection` | Sí | Cadena de Supabase con TLS; ver abajo. |
| `Frontend__BaseUrl` | Sí | URL HTTPS pública de la web, por ejemplo `https://app.example.com`. |
| `Cors__AdditionalOrigins__0` | No | Origen adicional exacto, si se usa otro dominio. |
| `DataProtection__ApplicationName` | Sí | `dj-requests` (no cambiar entre despliegues). |
| `DataProtection__CertificateBase64` | No | PFX en Base64 para cifrar el key ring en reposo. |
| `DataProtection__CertificatePassword` | No | Contraseña del PFX; solo como secreto. |
| `FileStorage__Provider` | Sí | `Supabase` |
| `Supabase__Url` | Sí | `https://<ref>.supabase.co` |
| `Supabase__ServiceRoleKey` | Sí | Secreto del backend; nunca en web/móvil. |
| `Supabase__StorageBucket` | Sí | `profile-photos` |
| `Supabase__TimeoutSeconds` | No | `30` |
| `ForwardedHeaders__Enabled` | Sí | `true` en Render. |
| `ForwardedHeaders__ForwardLimit` | No | `1` |
| `ForwardedHeaders__KnownProxies__0` | No | IP del proxy, si Render la expone de forma estable. |
| `Retention__Enabled` | No | `false` al inicio; activar tras validar el worker. |

Cadena de conexión: usar conexión directa o **pooler de sesión**, no el pooler de transacciones sin revisar transacciones, bloqueos `FOR UPDATE`, estado de sesión y prepared statements. Con pooler de sesión, el usuario suele ser `postgres.<ref>` y el host `aws-0-<region>.pooler.supabase.com:5432`. Validar TLS; no usar `Trust Server Certificate=true` en producción.

Para la beta se puede usar el rol propietario por simplicidad, pero el objetivo es un rol de aplicación sin superuser, sin `CREATE ROLE`/`CREATE DATABASE` y con permisos limitados al esquema de la aplicación. Si se usa el propietario en runtime, documentar la excepción y no reutilizar `service_role` para la conexión de EF.

### Web en Cloudflare Pages

| Variable | Valor |
|---|---|
| `DJ_REQUESTS_API_BASE` | URL HTTPS de la API, por ejemplo `https://api.example.com` |

El `postbuild` escribe `runtime-config.js` en `dist/dj-requests-web/browser`. El archivo `web/public/runtime-config.js` solo contiene el valor de desarrollo `/api`.

### Móvil

Crear `mobile/.env` local con:

```text
EXPO_PUBLIC_API_URL=https://api.example.com
```

No incluir claves de Supabase ni secretos en variables `EXPO_PUBLIC_*`.

## Orden de despliegue

### 1. Supabase Postgres

1. Crear el proyecto y conservar la contraseña de la base fuera del repositorio.
2. Elegir conexión directa o pooler de sesión; comprobar IPv4 si la red local no soporta IPv6.
3. Ejecutar el endurecimiento de `docs/sql/supabase-hardening.sql` como propietario, revisando antes los grants y políticas existentes.
4. Confirmar que `anon` y `authenticated` no tienen acceso a las tablas de `public`.
5. Crear/verificar el bucket privado `profile-photos` y la ausencia de políticas para `anon`/`authenticated` sobre `storage.objects`.
6. Aplicar las migraciones antes de arrancar la API; ver [Migraciones](#migraciones).

La API no usa la Data API de Supabase: se conecta directamente a PostgreSQL. No hace falta exponer `public` por PostgREST.

### 2. API en Render

1. Crear un Web Service desde el repositorio, runtime Docker, `Dockerfile` en la raíz, contexto en la raíz.
2. Configurar una sola instancia. Los grupos y conexiones de SignalR viven en memoria; varias réplicas requieren backplane y no están soportadas.
3. Añadir las variables de entorno de la tabla anterior.
4. Health check HTTP: `/health/ready`. El puerto de la aplicación es `10000` (`Dockerfile` fija `ASPNETCORE_URLS=http://0.0.0.0:10000`).
5. Construir la imagen Docker; el procesamiento con SkiaSharp no requiere licencia ni secretos de build.
6. Ejecutar las migraciones como paso explícito antes del primer arranque; no se ejecutan solas.
7. Crear el administrador con `--provision-admin` desde una consola/shell de Render. No guardar la contraseña en variables ni en el historial.
8. Verificar `GET /health/live` y `GET /health/ready`.

En el plan gratuito Render suspende la instancia por inactividad: SignalR se corta, el worker de retención se detiene y el primer acceso tarda. Para una beta con público real, usar una instancia siempre activa o aceptar esas limitaciones.

### 3. Cloudflare Pages

1. Crear el proyecto conectado al repositorio.
2. Directorio raíz: `web`. Comando de build: `npm ci && npm run build`. Directorio de salida: `dist/dj-requests-web/browser`.
3. Definir `DJ_REQUESTS_API_BASE` con la URL HTTPS de la API.
4. Sustituir en `web/public/_headers` el placeholder `https://API_DOMAIN_PLACEHOLDER` por el dominio real de la API. Revisar que `connect-src` e `img-src` incluyan ese dominio; `script-src` debe seguir sin `unsafe-inline` salvo que se justifique.
5. Confirmar que `_redirects` (`/* /index.html 200`) se publica y que las rutas `/join/:code` y `/room/:roomId` funcionan al recargar.
6. Configurar el dominio HTTPS y probar el flujo de invitado completo.

`runtime-config.js` e `index.html` se sirven con `Cache-Control: no-cache`; no cachear el archivo de configuración entre despliegues.

### 4. Móvil

1. Configurar `EXPO_PUBLIC_API_URL` con la API pública.
2. Verificar login, salas, QR, compartir, solicitudes, SignalR, reconexión, fotos y perfil contra la API real.
3. Para web, `npx expo export --platform web`; no se publica en tiendas en esta fase.
4. No cambiar identificadores de Android/iOS ni crear cuentas de tienda sin decisión explícita.

## Migraciones

Fuente ejecutable: migraciones de EF Core. No usar `EnsureCreated`, no duplicar DDL en `compose.yaml` y no migrar automáticamente al arrancar.

```cmd
cd C:\Users\juand\dj-requests\backend
dotnet tool restore --tool-manifest .config\dotnet-tools.json
```

Aplicar ambos contextos con el comando explícito:

```cmd
dotnet run --project src\DjRequests.Api -- --migrate
```

O por contexto, revisando antes el SQL de `backend/artifacts/`:

```cmd
dotnet ef database update --context DjRequestsDbContext --project src\DjRequests.Api --startup-project src\DjRequests.Api
dotnet ef database update --context AdminDbContext --project src\DjRequests.Api --startup-project src\DjRequests.Api
```

En Render, ejecutar el comando como one-off/shell con `ConnectionStrings__DefaultConnection` ya configurada. La migración `20261204225554_AddDataProtectionKeys` crea `data_protection_keys`; las migraciones históricas de admin y auditoría deben revisarse antes de aplicar. No aplicar migraciones destructivas sin backup y autorización.

## Data Protection, proxy y almacenamiento

- El key ring se persiste en `data_protection_keys` con `PersistKeysToDbContext<DjRequestsDbContext>()` y nombre de aplicación estable. Sin certificado, las claves quedan sin cifrar en esa tabla: proteger el acceso a la base y valorar `DataProtection__CertificateBase64`/`CertificatePassword`.
- Borrar o recrear la tabla de claves invalida tokens y cookies existentes; no hacerlo en caliente.
- `ForwardedHeaders` está habilitado en Production. Si `KnownProxies`/`KnownNetworks` quedan vacíos, la aplicación confía en las cabeceras del cliente directo: solo es aceptable si la API únicamente es accesible a través del proxy de Render. Configurar proxies estables cuando sea posible.
- El rate limiting por IP usa la IP resuelta por el middleware de forwarded headers; no se lee `X-Forwarded-For` manualmente.
- Las fotos se procesan en el backend y se suben ya procesadas a Supabase Storage. El bucket es privado; la API las sirve en `GET /api/profile-photos/{fileName}`. No devolver `ServiceRoleKey` ni URLs firmadas al cliente.
- Un fallo al borrar en Storage se registra como warning; pueden quedar huérfanos. Revisar/reconciliar periódicamente.

## Verificación mínima

Local, antes de publicar:

```cmd
dotnet build backend\DjRequests.slnx --nologo --artifacts-path C:\Users\juand\AppData\Local\Temp\opencode\dj-beta-build
dotnet test backend\tests\DjRequests.IntegrationTests\DjRequests.IntegrationTests.csproj --artifacts-path C:\Users\juand\AppData\Local\Temp\opencode\dj-beta-test
```

```cmd
cd web
npm run build
npm test -- --watch=false
```

```cmd
cd mobile
npm run typecheck
npm run lint
npm run test:requests
npm run test:share
npx expo export --platform web
```

Externo, después de desplegar:

- `GET /health/live` y `/health/ready` por HTTPS.
- Registro/login de DJ, crear sala, abrir `/join/{codigo}` en otro dispositivo, enviar canción y verla en la app del DJ.
- Subir/reemplazar foto y comprobar que la web la muestra sin exponer el bucket.
- Probar SignalR, reconexión y suspensión de Render.
- Comprobar CORS/WebSocket con el origen exacto de Cloudflare Pages.
- Verificar que `anon`/`authenticated` no leen tablas ni objetos de Storage.
- Confirmar que la retención está desactivada o que el worker corre de forma continua.

## Límites de planes gratuitos y operación

- Render gratuito suspende por inactividad; no garantiza worker continuo ni SignalR permanente.
- Supabase gratuito tiene límites de base, Storage, conexiones y pausas por inactividad; consultar los límites vigentes antes de la beta.
- Cloudflare Pages gratuito limita builds/requests según su plan vigente; revisar antes de una campaña.
- El plan gratuito no sustituye backups ni alta disponibilidad.
- Mantener una sola instancia de API mientras no exista backplane.

## Backups y rollback

- Exportar la base antes de aplicar migraciones y antes de cambios destructivos.
- No confundir el volumen o la retención del proveedor con un backup verificable.
- Un rollback de código no revierte una migración aplicada. Preparar el `Down`/SQL de reversión y revisarlo; no borrar datos para “arreglar” el esquema.
- La purga de retención es física e irreversible; no prometer recuperación de historial musical.
- Definir expiración de backups y volver a purgar datos vencidos tras una restauración.

## Procesamiento de imágenes

La API usa `SkiaSharp` 4.159.0 con `SkiaSharp.NativeAssets.Linux.NoDependencies` 4.159.0, ambos bajo licencia MIT. El build Release y la imagen Docker no necesitan licencia comercial ni secretos de build.

El procesamiento valida JPEG/PNG reales, aplica la orientación EXIF, limita dimensiones y píxeles, redimensiona y re-codifica para eliminar metadatos antes de guardar en Storage.

## Pendientes externos

- Crear cuentas/proyectos y desplegar; no ejecutado.
- Aplicar migraciones a una base real; no ejecutado.
- Verificar Supabase Storage, Data Protection con certificado, CORS, SignalR y retención en producción.
- Probar en Android/iPhone físicos y decidir el canal de distribución.
- Actualizar `docs/ESTADO.md` y los README con los resultados reales de cada despliegue.
