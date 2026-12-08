# Web de invitados (Angular)

Aplicación web para invitados de DJ Requests. Permite entrar con el código de la sala (o con el enlace/QR), ver el mensaje del DJ, enviar una canción y ver todas las solicitudes de esa sala. No incluye registro, login, votos, edición de solicitudes ajenas ni playlists.

## Requisitos

- Node.js 22.22.0 (probado con esa versión).
- API en `http://localhost:5000` con PostgreSQL y las migraciones aplicadas.
- `Frontend:BaseUrl` en `backend/src/DjRequests.Api/appsettings.Development.json` igual a `http://localhost:4200` para que el enlace de invitación apunte a esta aplicación.

## Instalación

Desde `web/`, con la versión de npm usada para generar el `package-lock.json`:

```cmd
npx --yes npm@11.6.2 install
```

No regenerar el proyecto con `ng new` ni actualizar dependencias de forma incidental.

## Desarrollo

```cmd
npm start
```

Abre `http://localhost:4200/`. El script ejecuta `ng serve --proxy-config proxy.conf.json`, que reenvía `/api` a `http://127.0.0.1:5000` durante el desarrollo. El proxy es solo de desarrollo: no configura el despliegue de producción.

Para la beta LAN, con la API escuchando en `0.0.0.0:5000`:

```cmd
npm run start:lan
```

Esto abre el servidor en `0.0.0.0:4200` con el mismo proxy y rutas relativas `/api`. Consulta `../docs/DEMO_LAN.md` para la configuración del backend, Expo, firewall y prueba en teléfonos.

## Build y pruebas

```cmd
npm run build
npm test -- --watch=false
```

- Build: `dist/dj-requests-web`.
- Pruebas: Vitest, 8 archivos y 56 pruebas (bienvenida, ingreso manual/por enlace, sesión por sala, formulario, normalización, idempotencia, cuota, paginación, perfil del DJ, mensaje del DJ y descarte de respuestas antiguas).

## Produccion (Cloudflare Pages)

- Directorio raiz: `web`. Build: `npm ci && npm run build`. Salida: `dist/dj-requests-web/browser`.
- Variable `DJ_REQUESTS_API_BASE=https://dj-requests-api.onrender.com/api`. El `postbuild` escribe `runtime-config.js`; no se incrusta la URL en el bundle. La base debe incluir `/api`; el cliente y el script la normalizan para que aparezca exactamente una vez.
- No se publican `_redirects` ni un `404.html` de raíz: Cloudflare Pages aplica su fallback SPA nativo y sirve `index.html` en `/join`, `/join/:code`, `/room/:roomId` y `/room/:roomId/dj`, también al recargar. Un `_redirects` que reescriba a `/index.html` entra en bucle con la normalización de `.html` de Pages y se descarta. Limitación aceptada: un asset inexistente también recibe `index.html` con `text/html`; devolver 404 solo para assets raíz exigiría moverlos a un subdirectorio. `public/_headers` aplica CSP y cabeceras de seguridad; el placeholder se sustituyó por `https://dj-requests-api.onrender.com` en `connect-src` e `img-src`.
- La API debe permitir el origen exacto de Pages en `Frontend:BaseUrl`/`Cors:AdditionalOrigins`; no usar comodines.
- Guia completa: `../docs/DEPLOY_BETA.md`.

## Rutas

- `/`: bienvenida de invitados; no crea sesión ni llama a la API.
- `/join`: entrada manual del código.
- `/join/:code`: entrada por enlace o QR; intenta unirse automáticamente.
- `/room/:roomId`: sala del invitado; exige una sesión válida para esa sala.
- `/room/:roomId/dj`: perfil público del DJ de la sala.
- `/privacy`: política de privacidad pública, retención y enlaces de eliminación.
- `/delete-account`: formulario público de eliminación para DJs. Inicia sesión con correo y contraseña, llama a `DELETE /api/auth/account` y descarta el token de la memoria; no hay otra pantalla de autenticación de DJ en la web.
- `*`: página no encontrada.

La identidad visual usa la marca de `../docs/brand/dj-requests-mark.svg` y las reglas de `../docs/DESIGN_SYSTEM.md`. El formulario de solicitudes usa etiquetas `.sr-only` con placeholders visibles según el mockup aprobado; los errores y la nota de obligatoriedad siguen siendo visibles.

## Sesión e idempotencia

- `POST /api/guest-sessions` con el código crea la sesión; el token se guarda en `sessionStorage` por sala.
- Solo los endpoints de invitado envían `X-Guest-Token`.
- Una sesión caducada se borra y se pide reingreso explícito; no se crean sesiones automáticamente.
- Cada envío genera `idempotencyKey`. Si la red falla de forma incierta, el reintento reutiliza la clave; cambiar los datos genera una clave nueva.
- El formulario se limpia solo cuando el servidor confirma el envío.
- Se respetan `canReceiveRequests`, la cuota de la sesión y el `429` con `Retry-After`.

## API utilizada

- `POST /api/guest-sessions`
- `GET /api/guest/rooms/{roomId}` (incluye `room.djMessage`)
- `GET /api/guest/rooms/{roomId}/dj`
- `POST /api/guest/rooms/{roomId}/requests`
- `GET /api/guest/rooms/{roomId}/requests?page&pageSize`
- `GET /api/generos` (catálogo activo, solo lectura)
- `POST /api/auth/login` y `DELETE /api/auth/account` (solo desde `/delete-account`; el token vive en memoria y se descarta al terminar)

## Límites conocidos

- El enlace/QR usa `http://localhost:4200/join/CODIGO`; `localhost` no es accesible desde otro teléfono. La configuración LAN queda pendiente y no se desactivaron los validadores de seguridad.
- No hay WebSockets ni polling: la lista y el mensaje del DJ se actualizan con "Actualizar" y "Cargar más". El mensaje se muestra solo si tiene contenido y conserva sus saltos de línea.
- La web aún no está desplegada; la configuración para Cloudflare Pages está preparada. La API pública es `https://dj-requests-api.onrender.com`.
- `soporte@ejemplo.com` en `/privacy` es un marcador de posición visible; debe sustituirse por un correo real antes de publicar en Google Play.
