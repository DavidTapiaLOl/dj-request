# Sistema de diseño — DJ Requests

Documento de identidad visual y criterios de interfaz para las tres aplicaciones: móvil del DJ (`mobile/`), web de invitados (`web/`) y escritorio administrativo (`desktop/`). En español; nombres de tokens e identificadores en inglés.

## 1. Identidad

Herramienta profesional para DJs y eventos nocturnos. Estilo oscuro, sobrio, moderno y legible con poca luz. El violeta es el color de acento y de la marca, no un relleno general. Evitar neón excesivo, elementos decorativos sin función, gradientes innecesarios y saturación de color. Priorizar claridad operativa: el DJ revisa la sala con prisa, en un entorno oscuro y con una mano.

## 2. Tokens de color

Valores canónicos por nombre semántico:

| Token | Valor | Uso |
|---|---|---|
| `background` | `#0B0D12` | Fondo principal de pantalla |
| `surface` | `#161A23` | Superficie de tarjetas y paneles |
| `surfaceRaised` | `#202634` | Campos, cabeceras y superficies elevadas |
| `surfaceMuted` | `#202634` | Fondos atenuados (mismo valor que `surfaceRaised`) |
| `border` | `#303848` | Bordes y separadores |
| `primary` | `#8B5CF6` | Acento principal, acciones primarias, foco |
| `primaryPressed` | `#7C3AED` | Acento en estado presionado |
| `neon.tones.primary.border` | `#D8B4FE` | Borde luminoso del neón violeta |
| `neon.tones.primary.glow` | `rgb(139, 92, 246)` | Color base del halo violeta; la opacidad depende de la intensidad y el estado |
| `neon.tones.success.border` | `#86EFAC` | Borde luminoso del neón de éxito |
| `neon.tones.success.glow` | `rgb(74, 222, 128)` | Color base del halo verde |
| `neon.tones.warning.border` | `#FDE68A` | Borde luminoso del neón de advertencia |
| `neon.tones.warning.glow` | `rgb(251, 191, 36)` | Color base del halo ámbar |
| `neon.tones.danger.border` | `#FCA5A5` | Borde luminoso del neón destructivo |
| `neon.tones.danger.glow` | `rgb(248, 113, 113)` | Color base del halo rojo |
| `textPrimary` | `#F5F7FA` | Texto principal |
| `textSecondary` | `#A7B0C0` | Texto auxiliar y secundario |
| `success` | `#4ADE80` | Estado "abierta" y confirmaciones |
| `warning` | `#FBBF24` | Estado "pausada" y avisos |
| `neutral` | `#6B7280` | Estado "cerrada"; acento neutro, **no** es error |
| `danger` | `#F87171` | Errores y acciones destructivas |

Reglas:

- Todo estado se comunica con **texto o icono además del color**; la paleta por sí sola no acredita accesibilidad.
- Verificar el contraste real de las combinaciones (fondo + texto + acento) usadas, no el token aislado.
- `neutral` y `danger` no son intercambiables: cerrar una sala es una operación legítima, no un error.
- Los colores previos del prototipo móvil (`#8a2be2`, `#f0e6ff`, `#34D399`, `#EF4444`, `#6B7280` fuera de este documento) quedan superados por estos tokens y deben migrarse al centralizar el tema, en una tarea futura de diseño.

## 3. Tipografía y espaciado

- Tipografía del sistema de cada plataforma; sin familias externas salvo decisión explícita.
- Escala orientativa: títulos 28–32; títulos de tarjeta 18–20; texto 16; auxiliar 14.
- Espaciado base: 4, 8, 12, 16, 24, 32.
- Radio: tarjetas 16, controles 12.
- Altura mínima de control táctil: 48.
- Adoptar unidades de cada plataforma (dp/sp en móvil, rem en web/escritorio).
- Soportar ampliación de texto del sistema y contenido largo (nombres de artista y canción hasta 200 caracteres) sin recortes ni solapamientos.

## 4. Componentes

Apariencia y estados para cada componente. Estados: normal, presionado, foco, deshabilitado, carga.

- **Botón primario**: fondo `primary`, texto claro; presionado `primaryPressed`; deshabilitado atenuado y no interactivo.
- **Botón neón**: opción explícita `appearance="neon"` de `AppButton`, con `neonTone="primary|success|warning|danger"` y `neonIntensity="strong|subtle"`. `primary` conserva fondo violeta y texto `onPrimary`; los tonos semánticos usan `surfaceRaised`, borde/texto del tono y halo correspondiente, sin sustituir éxito, advertencia o peligro por violeta. En web combina un halo cercano con otro exterior suave (10/16 px en `strong`, 6/12 px en `subtle`); en nativo usa sombra/elevación equivalentes. Normal visible en reposo, hover solo donde exista, presionado con aumento breve sin desplazamiento, carga y deshabilitado sin halo, foco de teclado con anillo sólido separado del brillo decorativo y reducción de movimiento respetada. El texto nunca recibe brillo.
- **Mapa de uso neón**: `strong` violeta para "Iniciar sesión", "Crear cuenta", las acciones de creación de sala, "Guardar cambios" y "Compartir enlace". `subtle` semántico para acciones de sala y solicitudes: Aceptar/Reabrir/Reactivar en verde, Pausar en ámbar, Rechazar/Cerrar/Confirmar cierre en rojo y Marcar reproducida en violeta. Las acciones repetidas dentro de solicitudes usan siempre `subtle`; Volver, cerrar sesión, toggle de contraseña, tabs, filtros, actualizar, reintentar, cargar más y navegación secundaria permanecen sin neón.
- **Botón secundario**: fondo `surfaceRaised`, borde `border`, texto `textPrimary`.
- **Botón destructivo**: texto o acento `danger`; siempre con confirmación previa.
- **Campo de texto**: etiqueta permanente (no solo placeholder), texto de ayuda opcional, estado de error con mensaje. Fondo `surfaceRaised`, borde `border`, foco `primary`. La superficie redondeada recorta únicamente el input y sus fondos de autofill; etiquetas, ayuda, errores y controles externos quedan fuera del recorte.
- **Selector de fecha/hora**: hereda la apariencia de campo de texto; conserva el contrato funcional de selección y apertura. En web, los ajustes para los valores internos de WebKit se limitan a una clase del componente y nunca sustituyen el selector nativo.
- **Tarjeta de sala**: fondo `surface`, radio 16, título (nombre), metadatos auxiliares (`textSecondary`), etiqueta de estado, área táctil completa que abre el detalle.
- **Mensaje del DJ**: tarjeta informativa con la etiqueta "MENSAJE DEL DJ" y el texto plano del DJ. En la app del DJ incluye título, subtítulo, vista del mensaje y acciones "Editar mensaje", "Añadir mensaje", "Guardar mensaje", "Cancelar" y "Quitar mensaje" con confirmación inline; conserva el borrador ante error, bloquea doble envío y muestra el error junto al campo. En la web de invitados solo aparece si hay mensaje, usa una tarjeta `panel`, conserva saltos de línea con `white-space: pre-wrap`, permite ajustar palabras largas y nunca interpreta HTML. El mensaje se presenta como texto interpolado y se actualiza al cargar o refrescar la sala, sin polling ni tiempo real.
- **Tarjeta de preferencias del público**: título, subtítulo y hasta cuatro filas de género con cantidad y barra relativa al género más solicitado; pista oscura `background` y relleno `primary`, sin porcentajes ni scroll interno. Incluye la nota "Solicitudes sin género: X" y estados de carga, sala vacía, solo sin género y error con reintento. Cada fila expone "Género: N solicitud(es)" como etiqueta accesible, sin depender del color ni de la barra.
- **Texto de género en tarjeta de solicitud**: debajo del artista o, si no hay artista, debajo del título. Texto sencillo sin fondo, borde, sombra ni estilo de chip; `textSecondary`, tipografía secundaria coherente con la tarjeta y separación discreta. Con género muestra "Género: [nombre]"; sin género, exactamente "Género no indicado". Los nombres largos pueden ocupar otra línea, con `maxWidth: 100%`, sin invadir enlace ni acciones. Etiqueta accesible con el mismo texto; nunca `danger` ni icono de error.
- **Búsqueda y filtros de solicitudes**: campo compartido con icono de búsqueda, placeholder "Buscar canción o artista", límite de 100 caracteres y acción accesible de limpiar visible cuando hay texto. Los estados Todas/Pendientes/Aceptadas/Reproducidas/Rechazadas forman una fila horizontal desplazable; la selección usa borde violeta, fondo violeta tenue, texto claro y `accessibilityState.selected`. Campo, filtros, actualizar, reintentar y limpiar criterios no usan halo neón y permanecen montados durante carga, error y vacío para conservar el foco. El toggle compacto "Solo destacadas" es independiente y combinable con búsqueda y estado; usa `accessibilityRole="switch"`, `accessibilityState.checked`, estrella rellena/contorno y la misma selección violeta tenue.
- **Destacado de solicitud**: estrella de contorno `textSecondary` y rellena `primary`, sin halo neón, fondo negro nuevo ni cambio de color como única señal. Área táctil de 48×48, etiquetas "Destacar solicitud"/"Quitar destacado", `accessibilityState.selected` y foco de teclado visible con borde violeta. Mientras se envía, solo se bloquean las acciones incompatibles de esa tarjeta; no hay actualización optimista. En error se conserva el valor anterior y se muestra el mensaje visible; un 409 usa exactamente "La solicitud cambió. Actualizamos sus datos; inténtalo de nuevo" y recarga sin reintentar la escritura.
- **Etiqueta de estado** (siempre con texto visible, nunca solo color):
  - Abierta: fondo oscuro + acento `success`.
  - Pausada: fondo oscuro + acento `warning`.
  - Cerrada: fondo oscuro + acento `neutral` + texto claro; verificar el contraste de esta combinación real (p. ej. `textPrimary` sobre `surfaceRaised` con borde `neutral`). No usar `danger`.
- **Mensaje de error**: `danger`, breve, con acción de reintento cuando aplique.
- **Estado vacío**: ilustración o icono discreto, texto explicativo, acción principal si existe. Con solo "Solo destacadas" activo muestra "Aún no tienes solicitudes destacadas" y la ayuda "Toca la estrella de una solicitud para tenerla a la mano"; con búsqueda, estado o combinación muestra "No hay solicitudes que coincidan".
- **Indicador de carga**: animación discreta; prefiere estados inline sobre bloqueos totales.
- **Tiempo real de solicitudes**: indicador compacto sin halo. Durante recuperación muestra "Reconectando…" y, tras fallo, "Sin conexión en tiempo real" con reintento manual; no desplaza automáticamente el contenido. Las altas usan una región `polite` con "Nueva solicitud recibida" o "N solicitudes nuevas". Si hay criterios activos aparece "Ver todas", única acción que limpia búsqueda/filtros y abre el listado general. Cambios de estado/destacado no generan aviso, sonido, vibración ni modal.
- **Confirmación de acciones**: diálogo con acción cancelable; destructivas con `danger`.

Todo control mostrado debe ejecutar una acción real. No se dibujan botones decorativos ni estados sin datos reales.

## 5. Formularios

- Mostrar errores tras `blur` o al enviar, nunca al abrir el formulario.
- Actualizar el error en cuanto se corriga el valor.
- Si falla la petición, conservar lo escrito para corregir sin volver a teclear.
- Distinguir visualmente: validación de campo, credenciales inválidas, error de red y error del servidor.
- La navegación no depende de la validez de todos los campos salvo envío explícito.
- Bloquear envíos duplicados mientras haya una petición en curso.
- Los selectores de calendario y hora conservan el contrato funcional ya implementado (apertura, selección, confirmación, cancelación sin emitir cambios).

## 6. Estados de sala

Alineado con los contratos reales (`estado` ∈ `abierta`/`pausada`/`cerrada`, más `hasEnded` de `RoomResponse`):

- **Abierta**: verde (`success`) + texto "Abierta".
- **Pausada**: ámbar (`warning`) + texto "Pausada".
- **Cerrada**: gris (`neutral`) + texto "Cerrada"; fondo oscuro, acento neutral y texto claro; no confundir con error.
- **Evento finalizado** (`hasEnded`): indicación explícita adicional ("finalizada" o equivalente) según datos reales del backend; nunca inferida solo por la hora en el cliente.
- Cerrar o pausar manualmente **no** significa eliminación; la eliminación ocurre 7 días tras el fin programado y no se muestra como un estado de interfaz.

## 7. Adaptación por aplicación

- **Móvil del DJ (`mobile/`, Expo/React Native)**: patrón táctil, tarjetas, áreas seguras respetadas, "Crear sala" siempre accesible; gestos solo como complemento a botones visibles.
- **Web de invitados (`web/`, Angular)**: prioridad de ancho de teléfono, misma identidad visual, invitados sin registro; nunca exponer playlists ni datos privados en la interfaz.
- **Escritorio administrativo (`desktop/`, Electron+Angular)**: tablas y densidad de información, aprovechar pantalla ancha, no estirar el diseño móvil; mostrar solo funciones realmente implementadas.
  - Login centrado y limitado a 440 px, marca hero con arcos, campos de correo/contraseña, un solo control mostrar/ocultar, validación tras blur o envío y errores visibles. Sin registro.
  - Listado con cabecera fija, búsqueda y filtro en una barra, tabla con nombre, correo, estado, alta y acción de detalle; paginación real y estados de carga, vacío, sin coincidencias y error.
  - Detalle con un único regreso, foto o inicial, nombre, correo, estado, alta, año, descripción y redes. No se muestran controles de suspensión, reactivación ni auditoría.
  - Foco visible, navegación por teclado, etiquetas accesibles, contraste AA y respeto a `prefers-reduced-motion`.

Estado actual: `mobile/` y `web/` existen; `desktop/` contiene la primera versión funcional de administración de solo lectura (Electron + Angular). Estas reglas se aplican a cada nueva pantalla.

## 8. Accesibilidad

- WCAG 2.2 nivel AA como objetivo verificable en contrastes y áreas táctiles.
- Foco visible en web y escritorio; navegación completa con teclado; orden lógico de tabulación.
- Etiquetas accesibles en campos y botones; los iconos informativos llevan texto o etiqueta.
- No comunicar estado solo por color (ver secciones 2 y 6).
- Soportar ampliación de texto sin recortar ni solapar contenido.
- Animaciones discretas; respetar la preferencia de reducción de movimiento del sistema.

## 9. Reglas de implementación

- Centralizar tokens en el tema de cada frontend (theme de React Native; variables CSS/tema en Angular); no repetir literales de color repartidos por pantallas.
- Reutilizar componentes existentes antes de crear uno nuevo.
- Limitar los selectores específicos de navegador a una clase del componente; no aplicar reglas globales a todos los inputs para resolver una diferencia de motor.
- Compartir nombres y significado de tokens entre plataformas; **no** exige código compartido entre React Native y Angular.
- Iconos compatibles con cada plataforma (móvil: Ionicons ya disponible en `mobile/`).
- Añadir dependencias visuales solo si son necesarias; evitar librerías de UI nuevas sin requerimiento.
- Datos y estados falsos de maqueta: prohibidos en pantallas conectadas al backend; una acción mostrada debe estar implementada.
- Una tarea de rediseño **no** cambia API, autenticación, reglas de negocio, validaciones, permisos ni rutas existentes sin instrucción explícita. La incorporación de la bienvenida en `/` y del ingreso manual en `/join` fue una decisión de producto aprobada; se conservaron `/join/:code` y las rutas de sala y perfil.
- Adopción progresiva: se puede mejorar pantalla por pantalla sin reescrituras totales.

## 10. Verificación

Checklist para cambios visuales:

1. Uso de tokens coherente con la sección 2 (sin colores fuera de tabla).
2. Revisados estados de carga, vacío, error y éxito donde apliquen.
3. Nombres largos (hasta 200 caracteres) y texto ampliado sin romper el diseño.
4. Vista en ancho de teléfono y, si aplica, escritorio.
5. Navegación y acciones preservadas: el cambio es visual, la lógica no cambia.
6. Distinguir compilación correcta de revisión visual real en navegador o dispositivo: pasar `tsc`/export no acredita el aspecto final.

## 11. Estado de implementación

- **Reglas acordadas**: este documento.
- **Componentes implementados**:
  - `mobile/src/theme/theme.ts`: tokens de color, espaciado, radios, tipografía, movimiento y layout; incluye `onPrimary` para texto sobre el violeta primario y tonos/intensidades centralizados del halo neón.
  - `mobile/src/components/BrandLogo.tsx`: marca D violeta con tres barras, wordmark separado, orientación `inline`/`stacked` y arcos tenues opcionales. Exporta `AuthBrand` (símbolo 88, arcos, wordmark 26) para que Login y Registro usen el mismo bloque visual.
  - `mobile/src/components/FadeInView.tsx`: opacidad y desplazamiento de 8 px en 250 ms, sin reiniciar al escribir o refrescar; respeta reducción de movimiento.
  - `mobile/src/components/AppButton.tsx`: variantes `primary`, `secondary`, `outline` y `danger`; apariencia explícita `appearance="neon"` con tonos `primary`, `success`, `warning`, `danger` e intensidades `strong`/`subtle`; altura mínima 48, radio 12, respuesta de presión con escala, foco, carga, deshabilitado y contenido con contraste según el tono. `outline` usa borde y contenido violeta.
  - `mobile/src/components/AppTextField.tsx`: etiqueta exterior u oculta para usar placeholder, ayuda, error, foco visible, toggle de contraseña con área táctil de 48, soporte multilinea y límite de caracteres, y tipografía Arial/sans aplicada al input real en web.
  - `mobile/src/components/AuthScreenContainer.tsx`: contenedor de autenticación con teclado, scroll, ancho máximo y fondo oscuro.
  - `mobile/src/components/ScreenHeader.tsx`: flecha segura, marca compacta 32/20 opcional y acción derecha icon-only accesible.
  - `mobile/src/components/RoomCard.tsx`: nombre sin truncar, estado, un solo icono de calendario con el intervalo completo, código y acción "Ver sala" a ancho completo; sin zona horaria visible ni chevron superior.
  - `mobile/src/components/DateTimeField/`: selector web `datetime-local` y selector nativo, integrados con el tema oscuro; etiqueta exterior o interior, tipografía Arial/sans y valor en `textPrimary`.
  - `mobile/src/features/rooms/roomsScreenState.ts`: reglas excluyentes de carga inicial, error, vacío y listado.
  - `mobile/src/features/rooms/RoomGenreInsightsCard.tsx` y `mobile/src/features/rooms/useRoomGenreInsights.ts`: tarjeta de preferencias del público y carga bajo demanda con una sola petición en vuelo, refresco al volver a foco y descarte por sala o desmontaje. La entrada de filas reutiliza `FadeInView`; no se anima en cada render.
  - `mobile/src/features/rooms/useRoomRequests.ts` y `requestListState.ts`: búsqueda con debounce, filtro por estado, toggle independiente de solo destacadas, paginación, deduplicación y descarte de respuestas tardías por clave de criterios y secuencia.
  - `mobile/src/features/profile/profileForm.ts`: normalización y validación de nombre, descripción, año y dominios HTTPS de redes sociales.
  - `web/src/app/shared/brand-logo/`: marca Angular reutilizable construida con la geometría de `docs/brand/dj-requests-mark.svg`; variantes `compact` para cabeceras y `hero` con arcos animados. El SVG es decorativo y el wordmark aporta el nombre visible.
  - `web/src/styles.scss`: tipografía Arial/sans, `color-scheme: dark`, utilidad `.sr-only`, botones de icono, foco, animación de entrada de 8 px/250 ms y respeto global a `prefers-reduced-motion`.
  - `desktop/src/styles.scss`: tokens CSS equivalentes a la identidad compartida, `color-scheme: dark`, tipografía Arial/sans, utilidades de botón/campo/badge/spinner, tabla y ficha de detalle; sin librerías visuales nuevas.
  - `desktop/src/app/shared/brand-logo/` y `desktop/src/app/shared/admin-header/`: marca reutilizable (compacta/hero) y cabecera administrativa con cuenta real y cierre de sesión.
  - `desktop/src/app/features/login/`, `djs-list/` y `dj-detail/`: login sin registro, listado con búsqueda/filtro/paginación y detalle de solo lectura; foto con fallback a inicial y redes abiertas mediante el proceso principal.
- **Verificación de escritorio**: `npm run build` correcto; 7/7 pruebas del renderer y 23/23 de Electron; smoke test con `SMOKE_OK interfaz Angular y preload cargados`. No se hizo inspección visual humana ni prueba manual contra API/BD.
- **Verificación de preferencias del público**: `npm run typecheck` y `npx eslint app src --ext .ts,.tsx` correctos; export web correcto. En Edge con API simulada se revisaron a 390 px y escritorio los estados con datos, dos géneros, sala vacía, solo sin género, carga y error; "Reintentar" consultó únicamente `genre-insights`. Pendiente la revisión en dispositivo móvil real.
- **Verificación de género en solicitudes**: `SolicitudEndpointsTests` con PostgreSQL 17/Testcontainers: **35/35 correctas**, incluida la conservación del nombre al desactivar el género y los flujos de creación, listados y actualización. `npm run typecheck`, `npx eslint app src --ext .ts,.tsx` y export web correctos. En Edge con API simulada se revisaron a 390 px y escritorio los estados pendiente, aceptada, rechazada y reproducida, con género, sin género, género inactivo y título/género largos sin artista; no hubo desbordamiento horizontal, las etiquetas quedaron dentro de la tarjeta y las acciones conservaron al menos 48 px. Capturas en `C:\Users\juand\AppData\Local\Temp\opencode\solicitud-genre\`. Pendiente la revisión en dispositivo móvil real.
- **Verificación de botones neón**: `npm run typecheck`, `npx eslint app src --ext .ts,.tsx` y export web correctos. En Edge con API simulada se revisaron a 390 px y 1280 px Login, Registro, Mis salas, Crear sala, Editar perfil y el detalle de sala abierta/pausada/cerrada con solicitudes pendientes y aceptadas. Se comprobaron los cuatro tonos, las dos intensidades, reposo, hover, foco, carga/deshabilitado, spinner, bloqueo de doble envío, controles excluidos sin halo, menor intensidad en acciones repetidas, ausencia de recorte/desbordamiento y una sola acción de creación en cada estado. Capturas en `C:\Users\juand\AppData\Local\Temp\opencode\neon-buttons-v2\`. Pendiente la revisión en Safari, iPhone y dispositivo móvil real.
- **Verificación de búsqueda y filtros de solicitudes**: `npm run test:requests` 7/7, `npm run typecheck`, `npm run lint` y export web correctos; backend 66/66 pruebas afectadas y 438/438 en suite completa con PostgreSQL 17/Testcontainers. No se realizó inspección visual de esta funcionalidad ni prueba en dispositivo real.
- **Verificación de destacado de solicitudes**: `SolicitudEndpointsTests` 65/65 y suite backend completa 451/451 con PostgreSQL 17/Testcontainers, incluidas 13 pruebas nuevas de valor por defecto, alta/baja persistente, no-op sin cambio de versión/fecha, payload inválido, 409, 404, retención/purga, concurrencia con cambio de estado, filtro combinado y paginación, privacidad de invitados, cuotas y `no-store`. `npm run test:requests` 8/8, `npm run typecheck` y `npm run lint` correctos. No se realizó inspección visual ni prueba en dispositivo real.
- **Verificación de compartir invitación**: `npm run test:share` 7/7, `npm run test:requests` 11/11, `npm run typecheck`, `npm run lint` y export web correctos. Los mocks cubren Web Share, ausencia de API sin copia automática, cancelación, payload Android/iOS, copia exacta y bloqueo single-flight. No se probó Safari/Chrome sobre HTTP LAN o HTTPS ni el diálogo del sistema en Android/iPhone reales.
- **Pantallas adaptadas**:
  - `Login` (`mobile/app/(auth)/login.tsx`): marca grande con arcos, "Bienvenido de nuevo", subtítulo, correo, contraseña, "Iniciar sesión" y enlace único a registro con área táctil de 48. Conserva los mensajes de error y la lógica de autenticación existentes.
  - `Registro` (`mobile/app/(auth)/register.tsx`): flecha arriba a la izquierda, `AuthBrand` centrada (mismo símbolo, arcos y wordmark que Login), "Crea tu cuenta", subtítulo, nombre artístico, correo, contraseña, ayuda "Mínimo 12 caracteres" y enlace único a login.
  - `Crear sala` (`mobile/app/(app)/create.tsx`): solo flecha en el header; `BrandLogo` 64/22 dentro del contenido, alineado arriba y centrado horizontalmente, "Crea una sala", subtítulo, campos "Nombre de la sala" (placeholder), "Inicio del evento" y "Fin del evento" (etiqueta interior), botón "Crear sala". **No muestra zona horaria**; conserva `timezone`, validaciones, payload y navegación al detalle mediante `router.replace`.
  - `Mis salas` (`mobile/app/(app)/index.tsx`): marca compacta, cierre de sesión icon-only, saludo real, "Mis salas" y acceso permanente "Mi perfil". Carga inicial solo con indicador; sin salas solo "Crear mi primera sala"; con salas solo el botón superior "Crear sala"; error inicial solo error y "Reintentar". Al volver del detalle o tras crear, recupera el listado con `useFocusEffect` sin logout ni recarga manual.
  - `Detalle de sala` (`mobile/app/(app)/room/[id].tsx`): nombre en fila propia, estado, un solo horario, tarjeta "Invita a tu público" con código real, QR 120 sobre blanco, "Compartir enlace" con neón violeta principal y acciones semánticas Pausar/Reabrir/Reactivar/Cerrar dentro de la misma tarjeta. En web, "Copiar enlace" es una acción secundaria explícita. Ambas acciones bloquean pulsaciones simultáneas; cancelar compartir es neutral, copiar solo confirma tras éxito y la URL seleccionable aparece si la API correspondiente no está disponible o falla. QR, compartir, copiar y fallback usan el mismo `inviteUrl`. Solicitudes sin carátula ni miniatura; "Abrir canción" solo con URL HTTP/HTTPS válida; acciones Aceptar, Rechazar y Marcar reproducida en filas completas y con halo `subtle`. Cada tarjeta muestra una etiqueta de género bajo el artista o el título, o "Género no indicado" cuando la solicitud no lo informa.
  - `Mi perfil` y `Editar perfil` (`mobile/app/(app)/profile/`): foto real o placeholder, descripción, año y redes; edición conectada a API con estados de carga, éxito y error, selección de JPEG/PNG mediante `expo-image-picker`, confirmación inline para quitar foto, "Guardar cambios" con neón violeta y sincronización del nombre artístico del contexto autenticado.
  - Perfil invitado (`web/src/app/features/dj-profile/`): ruta `/room/:roomId/dj`, foto o inicial, nombre, año, descripción y redes reales. Los enlaces externos abren otra pestaña con `noopener noreferrer`; la sala incorpora la acción "Conoce al DJ" y no muestra formularios ni datos privados en esta vista.
  - Bienvenida web (`web/src/app/features/welcome/`): ruta `/`, marca compacta, marca central con arcos, pasos 01/02/03 y un único botón "Ingresar código" a `/join`. No realiza llamadas API ni crea sesión. En 320×568 el contenido hace scroll y el botón queda alcanzable.
  - Ingreso web (`web/src/app/features/join-code/`): rutas `/join` y `/join/:code`. Flecha de vuelta al inicio, marca compacta y central, un campo visible "Código de sala", ayuda "10 caracteres · letras y números" y botón "Entrar a la sala". Conserva la entrada automática por QR, la validación, el bloqueo de doble envío y el código escrito tras un error.
  - Sala web (`web/src/app/features/room/`): marca compacta y "Conoce al DJ" en cabecera; "ESTÁS EN LA SALA", nombre real, estado textual, nombre artístico real cuando el perfil está disponible y horario. El formulario "¿Qué quieres escuchar?" usa labels `.sr-only` con placeholders visibles, y el listado "Solicitudes de la sala" muestra canción, artista y estado, más actualización, paginación, enlace y estados de carga/vacío/error. No muestra carátulas, votos ni reproductores.
  - **Selector de modo de envío (sala web)**: `fieldset` con radios segmentados accesibles ("Pedir canción" inicial y "Compartir playlist") con tokens del tema (`--djr-primary`, `--djr-radius-control`, `--djr-surface-raised`), foco visible y estado activo violeta con texto sobre primario. El h2 cambia según el modo. Cada modo tiene su propio formulario con estado independiente (el intento pendiente de un modo no se pierde al cambiar); el formulario de playlist pide nombre opcional (≤200) y enlace obligatorio con validador estricto propio (absoluta http/https, con host y sin credenciales), conserva lo escrito tras un error, reutiliza la clave de idempotencia en el reintento y muestra la nota de privacidad "Solo el DJ podrá ver esta playlist". Tras el éxito no se recarga el listado público. Esta excepción de labels `.sr-only` con placeholder visible se aplica también al formulario de playlist, en la misma sala.
  - **Móvil del DJ — pestañas de sala** (`mobile/app/(app)/room/[id].tsx`): selector segmentado con `accessibilityRole="tablist"` y botones `role="tab"` + `accessibilityState.selected`, área táctil 48, activo en `primary` con `onPrimary` e inactivo en `surfaceRaised` con `border`. "Solicitudes" sigue siendo la pestaña inicial con su contenido intacto; "Playlists" carga de forma perezosa y muestra nombre o "Playlist sin nombre", fecha de envío en la zona de la sala, "Abrir playlist" (`Linking` en nativo y `<a target="_blank" rel="noopener noreferrer">` en web) y estados de carga, vacío, error con "Reintentar", refresco y "Cargar más". Sin acciones de estado ni votos.
  - **Búsqueda de solicitudes del DJ** (`mobile/app/(app)/room/[id].tsx`): controles sobre la lista, filtro horizontal sin desbordar la página, toggle "Solo destacadas" y estado vacío diferenciado. Cambiar de pestaña conserva criterios; cambiar de sala los restablece. Las acciones confirmadas reconsultan el criterio activo y las preferencias de género no cambian al buscar, filtrar o destacar.
  - **Destacado de solicitudes del DJ** (`mobile/app/(app)/room/[id].tsx`): estrella por tarjeta con estado privado, envío sin actualización optimista y error visible; el 409 recarga los datos actuales sin reintentar la escritura. El toggle "Solo destacadas" se combina con búsqueda y estado, reinicia la paginación al cambiar y no altera las preferencias del público.
  - **Excepción aprobada de etiquetas**: en el formulario de solicitudes de la web de invitados las etiquetas son visualmente ocultas (`.sr-only`) y los placeholders son visibles, según el mockup aprobado. La etiqueta accesible se conserva para lectores de pantalla. Esta excepción no se extiende a autenticación ni a formularios del DJ.
- **Reglas de encabezado único**
- Los encabezados deben ser únicos por pantalla. El header nativo de Expo Router (`headerShown`) debe desactivarse cuando se presenta un `ScreenHeader` personalizado. Evitar superposición de dos barras. El botón "Volver" usa `router.canGoBack() ? router.back() : router.replace("/(app)")`.
- **Reglas de mensajes de error visibles**
- Los errores se comunican con `Text`/`View` visibles, nunca solo con `Alert.alert`. Un 401 de login muestra "Correo o contraseña incorrectos"; un fallo de red muestra un mensaje de conexión; un 429 indica "Demasiados intentos" y usa `Retry-After` cuando está disponible. No se desmonta el formulario durante el envío.
- **Reglas de calendario y hora**
- `DateTimeField/` conserva las implementaciones web (`type="datetime-local"`) y nativa. En Crear sala las etiquetas visibles son "Inicio del evento" y "Fin del evento", integradas dentro del control. Seleccionar fecha no borra la hora ni viceversa; cancelar no modifica el valor. No se actualiza la dependencia `@react-native-community/datetimepicker`.
- **Reglas de campos y errores compartidos**
- Valor de input en `textPrimary`, placeholder diferenciado, un mensaje por campo, ayuda separada del error, sin errores al abrir un formulario intacto, validación tras `blur` o envío y bloqueo de envíos duplicados. El control real usa Arial con fallback sans-serif en web y la sans del sistema en nativo; no se hereda una serif del navegador.
- **Criterios de privacidad visual**
- No se muestran carátulas, miniaturas ni espacios reservados para imágenes de canciones. El QR es estático y se dibuja sobre superficie blanca. Los enlaces se validan antes de ofrecer la acción.
- **Verificación ejecutada**:
  - `npx tsc --noEmit`: sin errores. Fue necesario retirar un `.expo/types/router.d.ts` generado y corrupto en Windows; es caché, no código fuente.
  - `npx expo export --platform web`: exportación correcta.
  - `npx expo lint`: 0 errores y 0 avisos. En esta tarea hubo que retirar `mobile/dist/` (artefacto gitignored de un export anterior): ESLint lo procesaba como bundle Metro y producía unos 1800 errores falsos de `__d`/`no-undef`; no es código fuente y se regenera con `expo export`.
  - Suite completa backend con PostgreSQL real mediante Testcontainers: 278 pruebas correctas, incluidas 36 del perfil. Con la tarea 12 (playlists): **344/344 correctas**, incluidas 36 nuevas de playlists.
  - `npm test -- --watch=false` en `web/`: 29 pruebas correctas en 7 archivos, incluidas bienvenida, ingreso, perfil invitado y carga tolerante del nombre del DJ. Con la tarea 12: **45/45 correctas**. Con el mensaje del DJ: **52/52 correctas**, incluida la tarjeta y el descarte de respuestas antiguas de sala y lista.
  - `npm run build` en `web/`: compilación de producción correcta; salida `web/dist/dj-requests-web`. El presupuesto de 4 kB del componente `room.page.scss` se respetó recortando reglas del selector de modo, no subiendo el presupuesto. En el mensaje del DJ se agruparon reglas existentes para mantener el build sin advertencias de presupuesto.
  - Pruebas backend del mensaje del DJ con PostgreSQL 17/Testcontainers: **125/125 correctas** (`RoomEndpointsTests` + `GuestEndpointsTests`), sin fallos.
  - Prueba automatizada con Playwright y API simulada sobre el build de producción: bienvenida → ingreso → sala, `/join/:code` directo, nombre del DJ, placeholders, labels `.sr-only`, ausencia de errores en formulario intacto, validación de envío vacío sin POST, envío correcto con POST único y formulario limpio, actualización accesible, estados de la lista y ausencia de desbordamiento horizontal a 390, 320 y escritorio. A 320×568 el contenido de bienvenida hace scroll y el CTA es alcanzable con tolerancia subpíxel.
  - Movimiento reducido: arcos sin animación y contenido con duración mínima; sin movimiento, los arcos permanecen visibles al terminar la animación normal.
  - Capturas locales generadas en `C:\Users\juand\AppData\Local\Temp\opencode\dj-web-redesign-shots`. **No se realizó inspección visual humana ni del modelo sobre los PNG**; las comprobaciones anteriores son de DOM, medidas y comportamiento, no acreditan fidelidad visual completa.
- **Limitaciones**: se añadió `expo-image-picker` compatible con Expo SDK 51 y su plugin de permisos; no se cambió el mecanismo de autenticación ni el manejo de concurrencia existente. La verificación de frontend compiló y probó los contratos, pero no incluyó una inspección visual real en Android/iPhone ni una sesión manual completa contra la API. `app.json` usa `userInterfaceStyle: "dark"`; la identidad móvil (icono, adaptive icon, splash y favicon) se generó desde `docs/brand/dj-requests-mark.svg` con fondo `#0B0D12`. En la web de invitados no se muestra un estado "Finalizada" porque `RoomMinimal` del invitado no expone `hasEnded`; solo se muestran `Abierta`, `Pausada` y `Cerrada` reales, sin inferir el fin desde la hora local.
