# DJ Requests — Administración de escritorio

Aplicación Electron + Angular para administrar DJs. La primera versión permite iniciar sesión, consultar el listado con búsqueda, filtro por estado y paginación real, y abrir el detalle de cada DJ, incluidas sus redes sociales. No incluye suspender, reactivar, editar DJs ni consultar auditoría.

## Requisitos

- Node.js `22.22.0` y npm `10.9.4` (versiones usadas y verificadas en este proyecto).
- API de DJ Requests accesible desde el equipo.
- Una cuenta administrativa existente. No hay registro público ni credenciales de ejemplo en este repositorio.

El archivo `.npmrc` fija `legacy-peer-deps=true` porque npm 10.9.4 falla al resolver los peers opcionales de Vitest 4 en este árbol. No cambia las versiones del `package-lock.json`.

## Instalación y build

Desde `C:\Users\juand\dj-requests`:

```powershell
Set-Location desktop
npm install
npm run build
```

`npm run build` genera:

- interfaz Angular: `desktop\dist\desktop\browser\`
- proceso principal y preload: `desktop\dist-electron\`

## Ejecutar

La API de desarrollo se toma de `DJ_REQUESTS_API_BASE`; si no se define, se usa `http://localhost:5000`.

```powershell
$env:DJ_REQUESTS_API_BASE = "http://localhost:5000"
npm start
```

Para una build distribuida, `DJ_REQUESTS_API_BASE` es obligatoria y debe usar HTTPS. La aplicación no incluye la API ni la base de datos.

### Desarrollo con recarga de Angular

```powershell
npm run dev
```

El script compila Electron, inicia `ng serve` en `http://localhost:4200`, espera a que responda y abre Electron con `DJ_REQUESTS_DEV_SERVER_URL` apuntando a ese servidor local. Para detenerlo, cierra la ventana de Electron o pulsa `Ctrl+C` en la terminal.

El servidor de desarrollo solo se acepta en `localhost` o `127.0.0.1`.

## Pruebas y verificación

```powershell
npm run test:electron
npm run test:renderer
npm run test:ipc-sender
npm run build
```

Prueba de humo de la ventana, el preload y la carga de Angular:

```powershell
$env:DJR_SMOKE_TEST = "1"
npm start
Remove-Item Env:DJR_SMOKE_TEST
```

La salida correcta termina con `SMOKE_OK interfaz Angular y preload cargados`. La prueba abre Electron y se cierra sola; no inicia sesión ni modifica datos.

Prueba de emisor IPC legítimo (regresión de sender validation, sin credenciales ni API real):

```powershell
npm run test:ipc-sender
```

La salida correcta termina con `IPC_SENDER_OK`. Verifica que la ventana confiable puede usar `getSession` y `login`, y que otra ventana con el mismo preload pero distinta ventana/URL no confiable recibe `forbidden`.

## Seguridad y alcance

- El proceso principal conserva los tokens solo en memoria. El renderer Angular no recibe tokens ni llama directamente a la API.
- La API se consume desde Electron con `fetch`; las únicas rutas usadas son login, refresh, me, listado y detalle administrativo de DJs.
- El preload expone operaciones concretas con `contextBridge`; `nodeIntegration` está desactivado, `contextIsolation` y `sandbox` activados.
- La ventana no navega a dominios externos. Los enlaces sociales se abren en el navegador solo para dominios permitidos y HTTP/HTTPS sin credenciales ni puertos personalizados.
- La build usa una CSP estricta. El renderer no carga HTML de usuarios ni reproduce audio.
- La sesión no se persiste entre reinicios de la aplicación: al cerrar, los tokens en memoria se pierden y hay que iniciar sesión de nuevo.
- No se generan instaladores, firma de código ni publicación. No hay actualización automática.

## Notas de operación

- El listado y el detalle son de solo lectura. La suspensión/reactivación y la auditoría pertenecen al backend y no se muestran en esta versión.
- Si el backend devuelve 401/403 de forma definitiva, la sesión se cierra y se muestra el aviso de inicio de sesión. Los fallos de red y los 5xx no borran la sesión.
- Las imágenes de perfil se resuelven contra el origen de la API; si no son válidas o fallan, se muestra la inicial del DJ.
- El enlace a una red social solo se abre después de validarlo en el proceso principal. Un enlace inválido muestra un error en la pantalla de detalle.
