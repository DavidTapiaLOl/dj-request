# DJ Requests — preparación de la beta pública

## Estado

Preparación local completada en código y configuración. **El usuario confirmó** que creó el proyecto de Supabase, el bucket privado `profile-photos`, aplicó el endurecimiento de `docs/sql/supabase-hardening.sql` y las migraciones en la base real. Esa confirmación es del usuario; **este agente no verificó** el proyecto, el bucket, los grants ni el historial de migraciones.

**API desplegada en Render (confirmado por el usuario):** `https://dj-requests-api.onrender.com`. **Web desplegada en Cloudflare Pages (confirmado por el usuario):** `https://dj-requests-web.pages.dev`. El agente no verificó el estado público posterior a las correcciones de esta tarea; tampoco verificó HTTPS público, CORS/WebSocket real, Storage real ni un Android/iPhone físico. En esta tarea no se aplicaron migraciones ni se ejecutó la provisión de administrador. Los avisos NU1902/NU1903 de dependencias quedaron cerrados; ver [Avisos de dependencias y runtime](#avisos-de-dependencias-y-runtime).

El procesamiento de fotos usa `SkiaSharp` 4.159.0 (MIT) con `SkiaSharp.NativeAssets.Linux.NoDependencies`; `dotnet publish -c Release` y la imagen Docker no requieren licencia comercial ni secretos de build.

## Avisos de dependencias y runtime

Los avisos NU1902/NU1903 que aparecían en el proyecto de pruebas quedaron cerrados sin suprimirlos ni desactivar NuGet Audit. Los paquetes afectados eran `System.Security.Cryptography.Pkcs` y `System.Security.Cryptography.Xml` 10.0.12, corregidos en 10.0.13:

- `GHSA-846f-f764-76mx` / CVE-2026-84008 (alta, Pkcs).
- `GHSA-2fmv-rv2c-59x7` / CVE-2026-70162 (moderada, Pkcs).
- `GHSA-7hqp-7c5m-4vq6` / CVE-2026-96960, `GHSA-c399-9853-6jmj` / CVE-2026-96959 y `GHSA-r955-8q5j-3h83` / CVE-2026-96958 (altas, Xml).

La API publicada no tenía paquetes vulnerables; el aviso era transitivo del proyecto de pruebas. Se fijó `System.Security.Cryptography.Xml` 10.0.13 en pruebas y NuGet resolvió Pkcs 10.0.13. La imagen final usa `aspnet:10.0.15`; verificar con `docker run --rm --entrypoint dotnet dj-requests-beta:local --list-runtimes` que muestra ASP.NET Core y .NET 10.0.15. Las DLL de `System.Security.Cryptography.Xml` y `System.Security.Cryptography.Pkcs` dentro de la imagen reportan FileVersion `10.0.1526.53008`. No cambiar solo un paquete y asumir que el runtime de la imagen se actualizó. El runtime local 10.0.12 no es el de la imagen; actualizarlo antes de ejecutar la API fuera de Docker en un entorno expuesto.

Comandos de auditoría:

```cmd
dotnet list backend\src\DjRequests.Api\DjRequests.Api.csproj package --vulnerable --include-transitive
dotnet list backend\tests\DjRequests.IntegrationTests\DjRequests.IntegrationTests.csproj package --vulnerable --include-transitive
```

## Topología objetivo

| Pieza | Servicio | Notas |
|---|---|---|
| API ASP.NET Core | Render Web Service con Docker | Una sola instancia, puerto 10000, HTTPS delante. |
| PostgreSQL 17 | Supabase Postgres | Conexión directa o pooler de sesión; TLS validado. |
| Fotos procesadas | Supabase Storage, bucket privado | Solo el backend usa la clave secreta `sb_secret_...` (o `service_role` legacy). |
| Web Angular de invitados | Cloudflare Pages | SPA con fallback nativo de Pages; API por configuración runtime. |
| App Expo | Expo SDK 58 / build Android posterior | `EXPO_PUBLIC_API_URL` apunta a la API pública. |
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
| `Supabase__ServiceRoleKey` | Sí | Clave secreta `sb_secret_...` (o JWT legacy `service_role`); solo backend, nunca en web/móvil. |
| `Supabase__StorageBucket` | Sí | `profile-photos` |
| `Supabase__TimeoutSeconds` | No | `30` |
| `ForwardedHeaders__Enabled` | Sí | `true` en Render. |
| `ForwardedHeaders__ForwardLimit` | No | `1` |
| `ForwardedHeaders__KnownProxies__0` | No | Solo si Render expone una IP estable que se pueda verificar; no inventar rangos. |
| `ForwardedHeaders__KnownNetworks__0` | No | CIDR confiable si se verifica con Render; no inventar rangos. |
| `Retention__Enabled` | No | `false` al inicio; activar tras validar el worker. |

Cadena de conexión: usar conexión directa o **pooler de sesión**, no el pooler de transacciones sin revisar transacciones, bloqueos `FOR UPDATE`, estado de sesión y prepared statements. Con pooler de sesión, el usuario suele ser `postgres.<ref>` y el host `aws-0-<region>.pooler.supabase.com:5432`. Validar TLS; no usar `Trust Server Certificate=true` en producción.

Para la beta se puede usar el rol propietario por simplicidad, pero el objetivo es un rol de aplicación sin superuser, sin `CREATE ROLE`/`CREATE DATABASE` y con permisos limitados al esquema de la aplicación. Si se usa el propietario en runtime, documentar la excepción y no reutilizar `service_role` para la conexión de EF.

`Supabase__ServiceRoleKey` acepta la clave moderna `sb_secret_...` o el JWT legacy `service_role`. Las claves modernas no son JWT: el cliente HTTP de Storage las envía únicamente en la cabecera `apikey`, nunca en `Authorization: Bearer`, porque el gateway intentaría validarlas como JWT. El JWT legacy sí se envía en ambas cabeceras.

### Web en Cloudflare Pages

| Variable | Valor |
|---|---|
| `DJ_REQUESTS_API_BASE` | `https://dj-requests-api.onrender.com/api` |

El `postbuild` escribe `runtime-config.js` en `dist/dj-requests-web/browser`. El valor debe incluir el prefijo `/api`: el cliente compone los endpoints como `apiBaseUrl + /guest-sessions`. El script y el cliente normalizan la base para que `/api` aparezca exactamente una vez, aunque se reciba el origen sin ruta o con barras finales. El archivo `web/public/runtime-config.js` solo contiene el valor de desarrollo `/api`.

### Móvil

Crear `mobile/.env` local con:

```text
EXPO_PUBLIC_API_URL=https://api.example.com
EXPO_PUBLIC_WEB_URL=https://dj-requests-web.pages.dev
```

`EXPO_PUBLIC_WEB_URL` es la base de los enlaces públicos de privacidad y eliminación de cuenta; si falta, la app usa `https://dj-requests-web.pages.dev`. La web debe exponer `/privacy` y `/delete-account` y coincidir con las URLs declaradas en Google Play Console.

No incluir claves de Supabase ni secretos en variables `EXPO_PUBLIC_*`.

Los perfiles de `mobile/eas.json` fijan la API pública para builds: `preview` produce un APK de distribución interna y `production` un AAB. El identificador Android definitivo es `com.djrequests.app`. No se ha vinculado el repositorio con un proyecto EAS ni se ha creado un artefacto nativo.

La migración local a Expo SDK 58 quedó validada con Expo Doctor 20/20, TypeScript, lint, 31/31 pruebas y exports Android/web. Un prebuild CNG temporal confirmó `compileSdk 37`, `targetSdk 36`, `minSdk 24`, arquitectura nueva, empaquetado no legado y los permisos previstos. Los recursos de marca de `mobile/assets/` se generaron desde `docs/brand/dj-requests-mark.svg` con fondo `#0B0D12`: icono, adaptive icon con zona segura, splash y favicon. No se compiló APK local porque no hay JDK instalado, por lo que páginas Android de 16 KB y comportamiento en dispositivo siguen pendientes. `npm audit --omit=dev` reporta tres avisos moderados transitivos de `minimatch` dentro de `@expo/fingerprint`; la corrección automática incompatible propone degradar Expo a SDK 52.

## Orden de despliegue

### 1. Supabase Postgres

**Confirmado por el usuario, no verificado por el agente:** proyecto creado, conexión elegida, endurecimiento de `docs/sql/supabase-hardening.sql` aplicado, bucket privado `profile-photos` creado y migraciones aplicadas. No repetir migraciones ni el endurecimiento en esta preparación.

Si se reconstruye el entorno desde cero:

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
6. Confirmar que las migraciones ya están aplicadas (ver [Migraciones](#migraciones)); no se ejecutan solas al arrancar.
7. Provisionar el administrador de forma interactiva desde la computadora del usuario, no desde una shell de Render. Ver [Provisión de administrador](#provisión-de-administrador).
8. Verificar `GET /health/live` y `GET /health/ready`.

En el plan gratuito Render suspende la instancia por inactividad: SignalR se corta, el worker de retención se detiene y el primer acceso tarda. El plan Free tampoco ofrece una shell/one-off fiable para ejecutar comandos operativos; por eso las migraciones y la provisión se hacen desde la computadora del usuario con conexión explícita a la base remota. Para una beta con público real, usar una instancia siempre activa o aceptar esas limitaciones.

### 3. Cloudflare Pages

1. Crear el proyecto conectado al repositorio, rama `feat/admin-desktop`.
2. Directorio raíz: `web`. Comando de build: `npm ci && npm run build`. Directorio de salida: `dist/dj-requests-web/browser`.
3. Definir `DJ_REQUESTS_API_BASE=https://dj-requests-api.onrender.com/api`.
4. En `web/public/_headers`, el placeholder `https://API_DOMAIN_PLACEHOLDER` ya fue sustituido por `https://dj-requests-api.onrender.com` en `connect-src` e `img-src`; `script-src` sigue sin `unsafe-inline`.
5. No publicar `_redirects` ni un `404.html` de raíz: Pages usa su fallback SPA nativo y sirve `index.html` en las rutas directas y al recargar. Un rewrite a `/index.html` entra en bucle con la normalización de `.html` de Pages y se descarta; un `404.html` raíz desactiva el fallback. Limitación aceptada: un asset inexistente también recibe `index.html` con `Content-Type: text/html`. Verificar `/join/:code`, `/room/:roomId`, `/room/:roomId/dj`, `/privacy` y `/delete-account`.
6. Configurar el dominio HTTPS y probar el flujo de invitado completo.

`runtime-config.js` e `index.html` se sirven con `Cache-Control: no-cache`; no cachear el archivo de configuración entre despliegues.

### 4. Móvil

1. Configurar `EXPO_PUBLIC_API_URL` con la API pública y `EXPO_PUBLIC_WEB_URL` con la web pública.
2. Verificar login, salas, QR, compartir, solicitudes, SignalR, reconexión, fotos, perfil y eliminación de cuenta contra la API real.
3. Abrir «Perfil > Eliminar cuenta», comprobar contraseña incorrecta, confirmación obligatoria, éxito y el aviso en login; verificar que privacidad abre `/privacy` en el navegador.
4. Para web, `npx expo export --platform web`; una exportación correcta no valida el binario nativo.
5. Usar el identificador definitivo `com.djrequests.app`; no cambiarlo después del primer build. No crear cuentas de tienda ni publicar sin decisión explícita.
6. Para Google Play, declarar en la ficha la URL de eliminación de cuenta (`https://dj-requests-web.pages.dev/delete-account`) y la política de privacidad (`/privacy`), y completar el formulario de seguridad de datos. Sustituir antes el correo de contacto de privacidad.
7. Los recursos `mobile/assets/icon.png`, `adaptive-icon.png`, `splash.png` y `favicon.png` ya usan el logo real de `docs/brand/dj-requests-mark.svg`; revisar visualmente el splash en un build de release porque Expo Go y los development builds no lo representan por completo.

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

Las migraciones ya fueron aplicadas a la base de Supabase según confirmación del usuario. **No volver a aplicarlas en esta preparación.**

Para una migración futura, ejecutarla desde la computadora del usuario con conexión explícita a la base remota. No pasar la cadena de conexión ni la contraseña como argumento de `dotnet` ni dejarlas en el historial de PowerShell. En la sesión actual, pedir la contraseña de forma oculta y construir la variable de entorno en memoria:

```powershell
$secure = Read-Host -AsSecureString "Contraseña de la base remota"
$plain = [System.Net.NetworkCredential]::new("", $secure).Password
$env:ConnectionStrings__DefaultConnection = "Host=<host>;Port=5432;Database=<db>;Username=<usuario>;Password=$plain;SSL Mode=Require"
Remove-Variable secure, plain

cd C:\Users\juand\dj-requests\backend
dotnet tool restore --tool-manifest .config\dotnet-tools.json
dotnet ef database update --context DjRequestsDbContext --project src\DjRequests.Api --startup-project src\DjRequests.Api
dotnet ef database update --context AdminDbContext --project src\DjRequests.Api --startup-project src\DjRequests.Api

Remove-Item Env:\ConnectionStrings__DefaultConnection
```

Sustituir solo los placeholders `<host>`, `<db>` y `<usuario>`. No imprimir la variable, no escribirla en el repositorio y no reutilizar la contraseña del administrador de la aplicación. La migración `20261204225554_AddDataProtectionKeys` crea `data_protection_keys`; las migraciones históricas de admin y auditoría deben revisarse antes de aplicar. No aplicar migraciones destructivas sin backup y autorización.

## Provisión de administrador

El plan gratuito de Render no ofrece una shell/one-off fiable. Provisionar el administrador desde la computadora del usuario con una conexión explícita a la base remota:

```powershell
$secure = Read-Host -AsSecureString "Contraseña de la base remota"
$plain = [System.Net.NetworkCredential]::new("", $secure).Password
$env:ConnectionStrings__DefaultConnection = "Host=<host>;Port=5432;Database=<db>;Username=<usuario>;Password=$plain;SSL Mode=Require"
Remove-Variable secure, plain

cd C:\Users\juand\dj-requests
dotnet run --project backend\src\DjRequests.Api -- --provision-admin

Remove-Item Env:\ConnectionStrings__DefaultConnection
```

El comando pide nombre, correo y contraseña del administrador de forma interactiva; la contraseña no se pasa como argumento ni se guarda en el historial. Sustituir solo los placeholders `<host>`, `<db>` y `<usuario>`. No ejecutar esta provisión en esta preparación: el usuario confirmó que el entorno de Supabase ya está preparado y no se debe duplicar la cuenta.

## Data Protection, proxy y almacenamiento

- El key ring se persiste en `data_protection_keys` con `PersistKeysToDbContext<DjRequestsDbContext>()` y `DataProtection__ApplicationName=dj-requests` (no cambiar entre despliegues). Sin certificado, las claves quedan sin cifrar en esa tabla: proteger el acceso a la base y usar el certificado descrito abajo.
- Borrar o recrear la tabla de claves invalida tokens y cookies existentes; no hacerlo en caliente.
- `ForwardedHeaders` está habilitado en Production. Si `KnownProxies`/`KnownNetworks` quedan vacíos, la aplicación acepta las cabeceras reenviadas de cualquier cliente directo. En Render la API solo es alcanzable a través de su proxy, pero Render/Cloudflare puede conservar o añadir valores de `X-Forwarded-For`; por eso no se considera validado el rate limiting público por IP hasta probarlo contra el servicio desplegado y confirmar la cadena real. No inventar rangos de proxies: si Render no publica rangos de entrada estables para configurar `KnownProxies`, dejar constancia de la limitación y no presentar la IP como identidad fuerte.
- El rate limiting por IP usa la IP resuelta por el middleware de forwarded headers; no se lee `X-Forwarded-For` manualmente. Las pruebas cubren que un cliente directo no conocido no puede saltarse el límite con `X-Forwarded-For`, y que un proxy configurado como conocido sí resuelve la IP reenviada. Esa prueba no acredita la cadena real de Render.

### Certificado de Data Protection (PowerShell)

Ejecutar en la computadora del usuario, fuera del repositorio. Conservar el PFX y su contraseña en un gestor de secretos o almacenamiento cifrado; no commitearlos, no imprimirlos y no regenerarlos en cada arranque.

```powershell
$pfxPath = Join-Path $env:USERPROFILE "dj-requests-data-protection.pfx"

$certificate = New-SelfSignedCertificate `
  -Type Custom `
  -Subject "CN=dj-requests-data-protection" `
  -KeyAlgorithm RSA `
  -KeyLength 2048 `
  -HashAlgorithm SHA256 `
  -KeyUsage KeyEncipherment `
  -KeyExportPolicy Exportable `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -NotAfter (Get-Date).AddYears(5)

$pfxPassword = Read-Host -AsSecureString "Contraseña del PFX"
Export-PfxCertificate -Cert $certificate -FilePath $pfxPath -Password $pfxPassword

$pfxBase64 = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($pfxPath))
$pfxBase64 | Set-Clipboard
Write-Host "Base64 copiado al portapapeles. Guárdalo como secreto; no lo pegues en el repositorio."
```

Configurar en Render, como secretos del servicio:

```text
DataProtection__ApplicationName=dj-requests
DataProtection__CertificateBase64=<contenido Base64 del PFX>
DataProtection__CertificatePassword=<contraseña del PFX>
```

Para una ejecución local, cargar los mismos valores solo en la sesión actual sin escribirlos en un archivo del repositorio:

```powershell
$env:DataProtection__CertificateBase64 = $pfxBase64
$env:DataProtection__CertificatePassword = [System.Net.NetworkCredential]::new("", $pfxPassword).Password
```

Respaldo y conservación: guardar una copia del PFX y la contraseña en el gestor de secretos, con acceso restringido y copia de recuperación. Mantener el mismo certificado entre despliegues; las claves ya cifradas solo se pueden leer con él. Si se pierde o se rota sin conservar el anterior, las claves existentes dejan de descifrarse y se invalidan tokens y cookies, aunque el key ring siga en la base. No subir el PFX al repositorio, a artefactos de build ni a logs.
- Las fotos se procesan en el backend y se suben ya procesadas a Supabase Storage. El bucket es privado; la API las sirve en `GET /api/profile-photos/{fileName}`. No devolver `ServiceRoleKey` ni URLs firmadas al cliente.
- Un fallo al borrar en Storage se registra como warning; pueden quedar huérfanos. Revisar/reconciliar periódicamente.

## Verificación mínima

Local, antes de publicar:

```cmd
dotnet build backend\DjRequests.slnx --nologo --artifacts-path C:\Users\juand\AppData\Local\Temp\opencode\dj-beta-build
dotnet test backend\tests\DjRequests.IntegrationTests\DjRequests.IntegrationTests.csproj --artifacts-path C:\Users\juand\AppData\Local\Temp\opencode\dj-beta-test
dotnet list backend\src\DjRequests.Api\DjRequests.Api.csproj package --vulnerable --include-transitive
dotnet list backend\tests\DjRequests.IntegrationTests\DjRequests.IntegrationTests.csproj package --vulnerable --include-transitive
docker build -t dj-requests-beta:local .
docker run --rm --entrypoint dotnet dj-requests-beta:local --list-runtimes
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
npm run test:profile
npm run test:account
npx expo export --platform web
npx expo export --platform android
```

Externo, después de desplegar:

- `GET /health/live` y `/health/ready` por HTTPS.
- Registro/login de DJ, crear sala, abrir `/join/{codigo}` en otro dispositivo, enviar canción y verla en la app del DJ.
- Subir/reemplazar foto y comprobar que la web la muestra sin exponer el bucket.
- Eliminar una cuenta de prueba desde la app y desde `/delete-account`: comprobar 204, desaparición de salas/foto, aviso en login y revocación del refresh token.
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

- API desplegada en Render en `https://dj-requests-api.onrender.com` y web desplegada en `https://dj-requests-web.pages.dev` (confirmado por el usuario). Falta publicar y verificar en Cloudflare Pages las correcciones locales de esta tarea.
- Verificar el proyecto de Supabase, el bucket privado, el endurecimiento y las migraciones; el usuario confirmó que están aplicados, pero el agente no los verificó.
- Verificar Supabase Storage con una clave `sb_secret_...` real, Data Protection con certificado, CORS, SignalR y retención en producción.
- Probar en Android/iPhone físicos y decidir el canal de distribución.
- Sustituir `soporte@ejemplo.com` en `/privacy` por un correo real y declarar las URLs de privacidad y eliminación en Google Play Console.
- Probar `DELETE /api/auth/account` en producción con una cuenta desechable; no requiere migración nueva porque usa las tablas existentes.
- Compilar e inspeccionar el primer APK con `com.djrequests.app` y los assets de marca definitivos antes de declarar compatibilidad con páginas de 16 KB.
- Confirmar en el servicio desplegado el tratamiento real de `X-Forwarded-For` antes de confiar en el rate limiting público por IP.
- Actualizar el runtime local 10.0.12 si se ejecuta la API fuera de Docker en un entorno expuesto; la imagen final ya usa 10.0.15.
- Los avisos NU1902/NU1903 están cerrados; no quedan paquetes vulnerables reportados por `dotnet list package --vulnerable --include-transitive`.
- Actualizar `docs/ESTADO.md` y los README con los resultados reales de cada despliegue.
