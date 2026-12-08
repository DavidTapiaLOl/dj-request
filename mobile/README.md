# DJ Requests - App Móvil

## Descripción
App móvil para DJs construida con React Native + Expo + TypeScript, conectada al backend real. Usa Expo SDK 58, React Native 0.88 y Continuous Native Generation (CNG).

## Estado de implementación
- [x] Pantallas de autenticación (Login, Registro)
- [x] Gestión de sesiones con expo-secure-store
- [x] Listado de salas con paginación
- [x] Crear sala con validación de fechas y zona horaria
- [x] Detalle de sala con QR y compartir
- [x] Cambio de estado (pausar/reabrir/cerrar)
- [x] Solicitudes con búsqueda, filtro por estado y paginación por criterios
- [x] Destacar solicitudes y filtrar solo destacadas
- [x] Preferencias globales de género independientes de los filtros
- [x] Mensaje del DJ por sala con edición, eliminación y borrador conservado
- [x] Solicitudes en tiempo real con SignalR, reconexión y reconciliación HTTP
- [x] Eliminación de cuenta desde el perfil con contraseña y confirmación
- [x] Enlaces a política de privacidad y eliminación de cuenta
- [ ] Probar en dispositivo físico
- [ ] Validar SignalR y refresh opaco en Android/iPhone físicos

## API publica (beta)

Para usar una API desplegada, crear `mobile/.env` con:

```text
EXPO_PUBLIC_API_URL=https://api.example.com
EXPO_PUBLIC_WEB_URL=https://dj-requests-web.pages.dev
```

`EXPO_PUBLIC_API_URL` es obligatoria. `EXPO_PUBLIC_WEB_URL` solo alimenta los enlaces públicos de privacidad y eliminación; si falta, se usa `https://dj-requests-web.pages.dev`. La web debe servir `/privacy` y `/delete-account`.

No incluir claves de Supabase ni secretos en variables `EXPO_PUBLIC_*`. La app exige `EXPO_PUBLIC_API_URL` y falla de forma explícita si falta. Para web, `npx expo export --platform web`; una exportacion correcta no acredita el funcionamiento en Android/iPhone fisicos. Guia completa: `../docs/DEPLOY_BETA.md`.

## Builds Android

- Nombre visible: `DJ Requests`.
- Identificador definitivo: `com.djrequests.app`. No cambiarlo después del primer build si se quiere actualizar la misma app en Google Play.
- `preview`: APK instalable para pruebas internas.
- `production`: AAB para Google Play.
- Ambos perfiles usan `EXPO_PUBLIC_API_URL=https://dj-requests-api.onrender.com`; no contiene secretos.

Los perfiles están preparados en `eas.json`, pero el proyecto no se ha vinculado a EAS ni se ha ejecutado un build remoto. Cuando se autorice:

```cmd
cd C:\Users\juand\dj-requests\mobile
npx eas-cli@latest build --platform android --profile preview
```

Los recursos `assets/icon.png` (1024×1024), `assets/adaptive-icon.png` (1024×1024 transparente), `assets/splash.png` (1024×1024) y `assets/favicon.png` (48×48) se generaron desde `docs/brand/dj-requests-mark.svg` con fondo `#0B0D12`. El adaptive icon mantiene el logo dentro de la zona segura circular del 66 % de Android y ya no quedan placeholders de Expo.

### Validación de SDK 58

- `npx expo install --check`: dependencias alineadas.
- `npx expo-doctor`: 20/20 comprobaciones.
- TypeScript, lint y 31/31 pruebas: correctos.
- Exports Android y web: correctos. El export Android valida el bundle Hermes, no genera un APK.
- Assets de marca: icono, adaptive icon, splash y favicon generados desde el SVG real; revisados visualmente y con la zona segura del adaptive icon verificada.
- Prebuild CNG temporal: `compileSdk 37`, `targetSdk 36`, `minSdk 24`, arquitectura nueva y empaquetado nativo no legado.
- Permisos Android efectivos previstos: Internet y lectura/escritura de almacenamiento solo hasta API 32 para selección de fotos. Cámara, micrófono, overlay y vibración están bloqueados.
- APK local no generado: el equipo tiene Android SDK/ADB, pero no un JDK disponible. La compatibilidad real de librerías con páginas de 16 KB requiere inspeccionar un APK/AAB compilado.

`npm audit --omit=dev` conserva tres avisos moderados transitivos de `minimatch` en `@expo/fingerprint`. La corrección automática propuesta degrada Expo a SDK 52 y no debe aplicarse; no quedan avisos altos después de migrar Zod a 4.6.7.

## Requisitos previos

### 1. Iniciar Docker/PostgreSQL
```cmd
cd C:\Users\juand\dj-requests
docker compose up -d
```
Verificar que el contenedor esté saludable:
```cmd
docker ps
```

### 2. Iniciar API en Development (con User Secrets)
```cmd
cd C:\Users\juand\dj-requests\backend\src\DjRequests.Api
dotnet run --environment Development
```
La API escuchará en http://0.0.0.0:5000 (configured en Program.cs con User Secrets).

### 3. Identificar IPv4 de Windows (para configurar el acceso desde el teléfono)
```cmd
ipconfig
```
Buscar "Dirección IPv4" del adaptador Wi-Fi o Ethernet (ej. 192.168.1.42).
Anote esta dirección - la usará en el siguiente paso.

### 4. Configurar variable de entorno en mobile
```cmd
cd C:\Users\juand\dj-requests\mobile
copy .env.example .env
```
Editar el archivo `.env` y reemplazar:
```
EXPO_PUBLIC_API_URL=http://192.168.1.42:5000
```

### 5. Iniciar Expo y abrir con Expo Go
```cmd
cd C:\Users\juand\dj-requests\mobile
npx expo start
```
- Escanear el código QR con el teléfono (misma red Wi-Fi)
- Usar la app Expo Go instalada

### 6. Verificar conectividad desde el teléfono
Abrir el navegador del teléfono y acceder:
```
http://192.168.1.42:5000/health/live
```
Debe responder con `"live"`.

## Recorrido de la demo

### Tiempo real
- Dependencia oficial fijada: `@microsoft/signalr` 10.0.11, última versión npm disponible al 4 de diciembre de 2026.
- Se conecta una sola vez al enfocar el detalle con la app activa. Segundo plano, pestaña web oculta y logout detienen conexión, listeners y reintentos.
- Tras conectar o reconectar primero se suscribe y después sincroniza por HTTP. Eventos durante una carga provocan otra sincronización; ráfagas se agrupan durante 300 ms.
- La sincronización conserva búsqueda, estado, "Solo destacadas" y todas las páginas cargadas. No recarga playlists; solo una alta refresca preferencias por género.
- El canal no garantiza exactamente una vez ni recupera eventos perdidos. "Actualizar" y "Reintentar" permanecen disponibles.
- Expo web y el bundle Android fueron compilados; el selector de fecha/hora usa un módulo nativo y requiere prueba real pendiente en Android/iPhone.

### 1. Registro
1. Abrir la app en Expo Go
2. Ir a "Registrarse"
3. Llenar: Nombre artístico, correo, contraseña (mín. 12 chars)
4. Presionar "Crear cuenta"
5. Se vuelve automáticamente al login con mensaje de éxito
6. Iniciar sesión con los datos registrados

### 2. Login
1. En la pantalla de login, ingresar correo y contraseña
2. Presionar "Entrar"
3. Si es exitoso, navega a "Mis salas"
4. Errores del backend se muestran en español (401 = credenciales inválidas, 429 = rate limit)

### 3. Mis salas
1. Se muestra lista de salas del DJ (paginada)
2. Si no hay salas, muestra botón "Crear sala"
3. Pull-to-refresh para actualizar
4. Error con botón "Reintentar" en caso de fallo de red

### 4. Crear sala
1. Presionar "Crear sala" en la lista o en el menú
2. Llenar el formulario:
   - **Nombre**: ej. "Mi Fiesta"
   - **Fecha de inicio**: seleccionar usando DatePicker (mostrará hora local del dispositivo)
   - **Fecha de fin**: debe ser POSTERIOR al inicio y al momento actual
   - **Zona horaria**: default "America/Mexico_City", visible al DJ
3. Las fechas se envían con offset explícito (ej. `2026-12-01T20:00:00-06:00`)
4. Al guardar, navega al detalle de la sala creada

### 5. Detalle de sala
1. Muestra: nombre, código, estado, fechas, caducidad
2. QR generado localmente con el `inviteUrl` exacto entregado por la API
3. "Compartir enlace" abre Web Share en web o Share de React Native en Android/iOS; cancelar es neutral y no se presenta como error ni como entrega confirmada
4. En Expo web, "Copiar enlace" solo confirma después de escribir en el portapapeles. Si compartir o copiar no están disponibles, muestra el mismo `inviteUrl` como texto seleccionable
5. Android incluye la URL completa en `message`; iOS entrega el texto y la propiedad `url` por separado
6. Botones de estado:
   - **Pausar**: PATCH /state con state="pausada"
   - **Reabrir**: PATCH /state con state="abierta" (solo antes del fin)
   - **Cerrar**: PATCH /state con state="cerrada" (confirma antes de ejecutar)
7. Si hay conflicto 409: "La sala cambió, datos actualizados" - recargar datos
8. Deshabilitar todos los cambios si `hasEnded` es true
9. No confundir estado "abierta" con evento todavía vigente
10. En la pestaña "Solicitudes", buscar por canción o artista y filtrar por Todas, Pendientes, Aceptadas, Reproducidas o Rechazadas
11. Tocar la estrella de una tarjeta para destacarla o quitar el destacado; el valor se conserva al refrescar y se elimina con la solicitud
12. Usar el toggle "Solo destacadas" junto con la búsqueda y el estado; si no hay destacadas se muestra "Aún no tienes solicitudes destacadas"
13. "Cargar más" y "Actualizar" conservan los criterios; cambiar de sala los restablece
14. Las preferencias del público representan todas las solicitudes y no cambian al buscar, filtrar o destacar
15. En la tarjeta "Mensaje del DJ", añade o edita un texto de hasta 300 caracteres, guárdalo o quítalo con confirmación; un 409 conserva el borrador y actualiza la versión de la sala

### 6. Eliminar cuenta
1. Ir a **Perfil > Eliminar mi cuenta**
2. Leer la advertencia, introducir la contraseña actual y marcar la confirmación
3. Presionar **Eliminar mi cuenta definitivamente**
4. La API responde 204 y elimina perfil, foto, salas, playlists y solicitudes; la app borra los tokens locales y detiene SignalR
5. El login muestra un aviso de éxito; una contraseña incorrecta devuelve 400 sin borrar nada
6. El enlace **Política de privacidad** abre la web pública

### 7. Cerrar sesión
1. En cualquier pantalla, ir a la opción de logout
2. Borra credenciales de expo-secure-store
3. Navega de vuelta a la pantalla de login
4. No afirma revocación del token en servidor

## Comandos útiles

### Verificar mensaje, búsqueda y coordinación de solicitudes
```cmd
cd C:\Users\juand\dj-requests\mobile
npm run test:requests
npm run test:share
npm run test:profile
npm run test:account
npm run typecheck
npm run lint
```

### Ver IPv4 LAN de Windows
```cmd
ipconfig
```
Buscar en la sección de adaptadores "Wi-Fi" o "Ethernet" la "Dirección IPv4".

### Verificar salud de la API
Desde el navegador del teléfono:
```
http://<IPv4>:5000/health/live → "live"
http://<IPv4>:5000/health/ready → "ready" (si BD conectada)
```

### Probar endpoints con curl (desde el PC)
```cmd
curl http://127.0.0.1:5000/health/live
curl -X POST http://127.0.0.1:5000/api/auth/register -H "Content-Type: application/json" -d "{\"email\":\"dj@test.com\",\"password\":\"pass1234pass\",\"artistName\":\"DJ Test\"}"
curl -X POST http://127.0.0.1:5000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"dj@test.com\",\"password\":\"pass1234pass\"}"
```

## Solución de problemas

### Problema: El teléfono no se conecta al API
- Verificar que ambos (PC y teléfono) estén en la misma red Wi-Fi
- Usar la IPv4 LAN del PC, NO localhost
- Desactivar temporalmente el firewall de Windows (o crear regla para red privada)
- Verificar que la API esté corriendo: `http://<IPv4>:5000/health/live`

### Problema: Error de autenticación (401)
- Verificar que el correo y contraseña sean correctos
- Si el token expiró, el sistema intenta refresh automático
- Si el refresh falla, navega de vuelta al login

### Problema: No se pueden crear salas
- Verificar que `endsAt > startsAt` y `endsAt > now`
- Que la fecha tenga offset explícito (Z o ±HH:mm)
- Que la zona horaria sea un identificador IANA válido

## Entrega

**Archivos creados en `mobile/`:**
- `app/` - Pantallas de React Navigation con Expo Router
- `src/api/` - Cliente API con DTOs y refresh coordinado
- `src/auth/` - Almacenamiento seguro con expo-secure-store
- `src/components/` - Componentes UI reutilizables
- `src/utils/` - Utilidades de fecha y manejo de errores
- `.env.example` - Ejemplo de configuración de variables de entorno
- `app.json` - Configuración de Expo
- `tsconfig.json` - Configuración de TypeScript
- `README.md` - Este documento

**Pendientes de probar en dispositivo físico:**
- [ ] Flujo completo: registro → login → crear sala → detalle/QR → pausar → reabrir → cerrar → logout → login
- [ ] Manejo de errores de red vs credenciales inválidas
- [ ] Eliminar cuenta desde Android e iPhone, incluido el aviso de login y los enlaces web
- [ ] Refresco de token en tiempo real
- [ ] Conversión de zona horaria en el dispositivo
- [ ] Selector nativo de fecha/hora en Android y iPhone
- [ ] Selección y subida de foto con los permisos generados
- [ ] Instalar un APK y comprobar arranque, páginas de 16 KB y todos los flujos contra la API pública

**Verificado automáticamente:**
- [x] Estructura de proyecto Expo + TypeScript + Expo Router
- [x] TypeScript sin excepciones esperadas
- [x] Expo Doctor para SDK 58 (20/20)
- [x] Dependencias alineadas con Expo SDK 58
- [x] 31/31 pruebas automatizadas
- [x] Export Android y web
- [x] API client con refresh coordinado
- [x] Almacenamiento seguro de tokens
- [x] Todas las pantallas implementadas según DTOs del backend
- [x] Validación de fechas con offset explícito
- [x] QR code local desde inviteUrl
- [x] Share API para compartir enlaces
- [x] Manejo de conflicto 409 en estado de sala
- [x] Estados de sala: abierta, pausada, cerrada
- [x] Paginación en listado de salas
- [x] Validaciones backend alineadas (email, password minlength, artistName)
