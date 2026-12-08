# VitaGo Corporate · Panel administrativo

Repositorio `frontend-web`: panel en React, TypeScript y Vite que consume directamente el backend Django mediante JWT. La publicación contiene archivos estáticos; no requiere un servidor Node de sesiones ni cookies de autenticación del panel. Node y npm se utilizan para desarrollar, compilar y ejecutar las pruebas.

El contrato oficial es [VITAGO_API_FRONTEND.md](./VITAGO_API_FRONTEND.md), actualizado a 0.57.0. El proyecto Flutter y el backend Django permanecen sin modificaciones.

## Iniciar el proyecto

Para ejecutarlo en contenedores, consultar [Docker del frontend](deploy/DOCKER.md). Hay dos archivos: `compose.yaml` para Corporate local y `compose.prod.yaml` para una imagen publicada en el servidor. No inicia ni modifica Django o PostgreSQL.

Requiere Node.js 22.12 o superior y npm. Se verificó con Node.js 24.18.0.

```powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Configurar `.env.local` con el origen del backend Corporate, **sin `/api/v1/`**, rutas, parámetros ni credenciales:

```dotenv
VITE_API_URL=https://backend-corporate.ejemplo.com
VITE_API_PROXY=false
```

La dirección es ilustrativa. Reiniciar Vite al cambiar las variables. Abrir `http://127.0.0.1:5173`. Sin URL configurada, se explica el problema y se deshabilita el acceso; no hay datos ficticios para ocultar errores.

Para el backend local existente puede conservarse `VITE_API_PROXY=true`: Vite reenvía las peticiones durante `npm run dev` para facilitar el desarrollo sin CORS. Compose local también activa ese flag al compilar y utiliza Nginx para reenviar la API. Ninguno de esos proxies almacena sesiones. En Vercel se mantiene `false`, para consultar directamente Django.

## Publicar en Vercel

El archivo `.env.production` configura el backend Corporate publicado en `https://vitago-back.interactivecore.app`. Vite lo utiliza al compilar; las variables del alojamiento tienen prioridad. El panel público confirmado es `https://frontend-web-eight-self.vercel.app`.

1. Configurar `VITE_API_URL` con el origen HTTPS del backend Corporate público.
2. Seleccionar Vite, compilación `npm run build` y directorio `dist`. [vercel.json](./vercel.json) incluye estos valores y las rutas internas de React.
3. Volver a desplegar después de cambiar la URL: Vite la incorpora durante la compilación.
4. Autorizar el origen exacto del panel en el CORS del backend y verificar el acceso desde el dominio publicado.

No se ejecuta `npm start` ni se requieren variables privadas de un servidor del panel. `VITE_WEB_SESSION`, `VITE_WEB_ORIGIN`, `BACKEND_URL` y `WEB_PUBLIC_ORIGIN` dejaron de utilizarse y pueden retirarse de la configuración del frontend. Ninguna variable `VITE_*` debe contener contraseñas, tokens o claves privadas.

Ver [deploy/README.md](./deploy/README.md) para CORS, configuración y comprobaciones.

## Alcance implementado

| Módulo                   | Funciones                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Acceso                   | Correo/contraseña, recuperación al recargar, perfil, permisos, rotación JWT y cierre de sesión                      |
| Resumen diario           | Pantalla propia con fecha operativa, filtros, paginación remota, detalle del motorista y temperaturas               |
| Reportes                 | Gráfico de entregas por rango en una consulta y descargas mensuales, quincenales y diarias en Excel o PDF           |
| Desvíos y avisos         | Notificaciones propias en Monitorear, lectura, paginación y enlace seguro a la solicitud; sin inferir desvío activo |
| Solicitudes              | Creación con catálogos autorizados, modalidades, tubos y frascos; agrupaciones, filtros, detalle e historial        |
| Operaciones              | Asignar/reasignar, corregir carga con motivo y cancelar según estado y permisos                                     |
| Evidencias               | Órdenes del día en páginas de diez, búsqueda por número o motorista asignado y consulta de imágenes privadas        |
| Motoristas               | Directorio, carga, cupos y configuración del departamento de operación                                              |
| Límites de motoristas    | Configuración compartida por empresa en Corporate o general de Network, según alcance y permisos                    |
| Usuarios                 | Alta por rol, perfil de motorista, edición, gestión de roles y contraseñas                                          |
| Ubicaciones y sucursales | Directorio paginado por categoría, alta conjunta desde Crear ubicación y autorización como origen o destino         |
| Administración           | Accesos directos a las altas y gestiones disponibles según los permisos de la cuenta                                |
| Empresas                 | Resumen por fecha con entregas por motorista y destinos, con directorio paginado en Network                         |
| Mi cuenta                | Datos, cambio de contraseña propia con autenticación LOCAL y cierre de todas las sesiones                           |

Las rutas y acciones se protegen por permisos. Las cuentas con `solicitud.crear` y `solicitud.ver_propias` pueden entrar a **Mis solicitudes** para crear y consultar sus propias solicitudes. **Administración** exige permisos administrativos. Los permisos de lectura de catálogos por sí solos no conceden acceso al panel. El gráfico de entregas requiere `empresa.ver`, `solicitud.ver` y `reporte.ver`. Las descargas requieren conjuntamente `repartidor.ver`, `reporte.ver`, `solicitud.ver`, `jornada.ver` y `evidencia.ver`. Django decide siempre la autorización y el alcance definitivos.

**Crear usuario** reúne el alta de cuentas y perfiles de motorista. Se puede crear la cuenta de motorista y registrar más adelante su perfil operativo con la placa. **Motoristas** conserva la consulta y la edición del perfil y la motocicleta. El enlace anterior `/vehiculos` redirige a `/motoristas`.

Se distinguen actividad del día y carga actual; cero y `null`; kilómetros medidos, consolidados e incompletos de jornadas cerradas. Los hitos y artículos no se suman para inventar cantidades. La capacidad y los límites los calcula el backend. Las tablas y selectores consultan una página del servidor cada vez.

Las respuestas se validan con Zod. Los errores por campo conservan los valores del formulario; se distinguen HTTP 400, 401, 403, 404, 409, 429 y 5xx de fallos de conexión. Ninguna operación de escritura se repite automáticamente.

La creación de solicitudes consulta `opciones-creacion/` por empresa, modalidad y origen. Solo permite elegir destinos devueltos por Django; al cambiar modalidad u origen descarta el destino anterior. Los envíos especiales dependen del catálogo autorizado y usan una descripción con `destino_id: null`. Se envían `cantidad_tubos` y `cantidad_frascos` explícitamente, sin `articulos`: ambos admiten cero, pero al menos uno debe ser positivo. El servidor crea el traslado y decide su asignación automática; el panel muestra el resultado real.

El contrato vigente no expone altas o edición de los datos generales de empresas ni edición de sucursales. El panel ofrece la consulta de esos registros y las altas disponibles. Desde 0.41.0 se retiró la configuración individual de límites del motorista.

En `/limites-motoristas`, Corporate consulta y modifica la configuración de una empresa mediante `organizaciones/empresas/{id}/limites-motoristas/`. La escritura requiere `empresa.administrar` y alcance de empresa completo o global. Si Django devuelve `alcance: RED`, se utiliza exclusivamente `organizaciones/configuracion/limites-motoristas/`; solo `configuracion.administrar` con alcance global habilita su edición. Un administrador de empresa cliente Network la consulta sin modificarla.

Los límites se aplican individualmente a cada motorista: no forman un fondo compartido entre conductores. El servidor valida reducciones contra la carga comprometida. Los formularios conservan campos y valores ante 400/403/409 y nunca repiten el PATCH automáticamente. Tras guardar se muestran los valores devueltos y se refrescan las consultas montadas de empresas, motoristas, disponibles y resúmenes; al volver a una pantalla se consulta de nuevo, sin caché persistida de cupos.

La entrega 0.45.0 confirma que las migraciones externas de tubos/frascos ya se aplicaron y que 0.44.0 está publicado en Render. La nueva versión de seguimiento 0.45.0 todavía requiere publicación del backend. Un 404 del nuevo endpoint se presenta como configuración no disponible, sin volver a la edición individual ni inventar límites. Esta adaptación queda local y no realiza operaciones de Git ni publicación.

## Tubos y frascos · 0.44.0

Los cupos son independientes. La configuración compartida incorpora `limite_frascos`, entero 1..2147483647; el valor inicial 20 lo asigna el backend y la web no lo inventa cuando falta. Listados, Monitorear y resúmenes conservan los conteos del servidor de carga comprometida, reservada, en transporte y disponible. El resumen separa frascos conocidos y operaciones sin cantidad registrada.

El detalle muestra **Editar tubos y frascos** según `puede_editar_carga` de Django. En Corporate, el gerente de sucursal con `solicitud.editar_carga_propia` puede corregir sus propias solicitudes hasta antes de confirmar la recolección. La administración conserva la regularización de cantidades históricas. El formulario envía el motivo y las cantidades mediante `PATCH /api/v1/solicitudes/{id}/carga/`. La selección de motoristas disponibles consulta ambas cantidades.

Los históricos `cantidad_frascos: null` aparecen como **No registrado**, nunca como cero. Los campos nuevos ausentes durante un despliegue anterior se muestran también como no disponibles; si se reciben, se valida su tipo. Se admite la lectura anterior de artículos como historial, sin reconstruir conteos ni volver a enviarlos en un alta.

## Recuperación temporal del servidor · 0.43.0

El 503 con `codigo: CIERRE_OPERATIVO_PENDIENTE` muestra la preparación temporal y conserva los formularios y la sesión. Respeta `Retry-After` (cinco segundos si ese encabezado no está accesible), deshabilita el reintento durante la espera y no repite escrituras automáticamente. El cliente evita enviar otras peticiones durante ese mismo intervalo. No se crean jornadas ni se ejecutan cierres desde la web.

## Sesión JWT y contraseñas

React llama a `iniciar-sesion/` de Django con `correo` y `contrasena`. Guarda juntos el access token, el refresh token, sus expiraciones y el identificador de sesión en `sessionStorage`, separados por origen del backend Corporate. No se guardan contraseñas ni se utiliza `localStorage`. Si el navegador bloquea el almacenamiento, la sesión permanece solo en memoria y no se recupera tras recargar.

Las consultas protegidas llevan `Authorization: Bearer`. Las peticiones usan `credentials: omit`, sin autenticación por cookies. Al recargar, se vuelve a consultar `mi-perfil/`; no se confía en permisos persistidos.

La renovación usa las expiraciones recibidas de Django, sustituye conjuntamente ambos tokens y coordina las peticiones concurrentes de esta pestaña con una sola renovación. Solo un GET puede repetirse una vez tras un 401. Un fallo de renovación elimina las credenciales y exige iniciar sesión, salvo el 503 temporal `CIERRE_OPERATIVO_PENDIENTE`, que conserva el par JWT para reintentar tras la espera. Las respuestas pendientes de una sesión anterior no pueden restaurarla ni sobrescribir un acceso nuevo.

La sesión se conserva en la pestaña. No se ofrece una sesión compartida automática entre pestañas; Django determina la revocación de las demás sesiones y cualquier consulta posterior con credenciales revocadas exige nuevo acceso. Los JWT son accesibles al JavaScript de la aplicación, como corresponde a este cliente directo.

El cierre actual utiliza `cerrar-sesion/` y elimina las credenciales tras el 204. Si no hay conexión, la pantalla permite salir localmente, sin afirmar que Django haya revocado la sesión. El cierre de todas las sesiones y el cambio autorizado de contraseña propia también eliminan las credenciales locales.

En modo `LOCAL`, una cuenta con contraseña temporal debe elegir una definitiva antes de ingresar al panel. También se puede cambiar la contraseña propia, recuperarla por correo y restablecer la de un usuario con un aviso opcional. Para activar la recuperación, el backend configura el envío de correos y `URL_WEB_RECUPERACION_CONTRASENA` con la URL del frontend seguida de `/confirmar-recuperacion`. Ver [contratos comprobados](./CONTRATOS_WEB_VERIFICADOS.md).

## Evidencias y retención mensual · 0.46.0

La evidencia histórica conserva sus datos aunque su fotografía deje de estar disponible. Se muestran `imagen_expira_en` e `imagen_eliminada_en`, si se reciben, respetando el desplazamiento UTC del servidor. La disponibilidad la determina `archivo_disponible`; la web no calcula los meses conservados ni decide un vencimiento con el reloj del equipo.

Una descarga 410 muestra **Imagen eliminada por retención**, conserva la evidencia y la sesión y actualiza el estado de la fila, sin ofrecer reintentos de esa imagen. Un 404 muestra **Imagen no disponible**. Si el listado indica ausencia pero no informa eliminación, se mantiene ese estado neutral: no se atribuye automáticamente a retención, porque también puede faltar un original anterior. Una fecha de eliminación informada permite identificar la retención en el listado.

Las descargas siguen siendo binarias, privadas y con Bearer, con JPEG/PNG/WebP admitidos y sin caché. Los object URLs se liberan al cerrar, cambiar de página o salir. El cliente admite archivos como `FormData`, deja que el navegador genere el encabezado multipart y no los transforma a Base64; la codificación y almacenamiento en PostgreSQL corresponden al backend. Este panel continúa con la consulta administrativa de evidencias, sin agregar cargas operativas del motorista ni tareas de importación o borrado.

Los campos nuevos se mantienen opcionales durante la actualización externa, sin inventar fechas. El contrato indica migraciones 0.46 aplicadas, publicación en Render pendiente y seis originales externos todavía pendientes de recuperación/verificación. Este proyecto no ejecuta ese mantenimiento ni verifica imágenes reales. Los cambios de la web permanecen locales y se prueban con una API simulada.

## Monitorear · Google Maps

### Almuerzo administrativo · 0.42.0

La sección **Almuerzos** (`/almuerzos`) está en el menú principal y en **Administración → Revisar almuerzos**. El acceso administrativo abre directamente el filtro «En almuerzo». Muestra tarjetas con motorista, estado explícito y hora de inicio, filtros remotos de empresa/perfil/almuerzo, paginación y actualización manual. Requiere `repartidor.ver` además del acceso administrativo al panel. Es una consulta del estado actual; no registra salidas o regresos ajenos.

Motoristas incorpora el filtro remoto `en_almuerzo=true/false`, combinado con los filtros y la paginación existentes. El directorio, el listado de Monitorear y la ficha seleccionada muestran el indicador y `almuerzo_iniciado_en`. Monitorear filtra los datos autorizados que ya ha consultado y diferencia «Sin información» de «Fuera de almuerzo». La hora de inicio conserva la fecha y el desplazamiento UTC del servidor; no se deduce desde el reloj del navegador ni desde `estado_operativo=PAUSED`.

Los campos nuevos son opcionales mientras se actualiza el backend externo. Su ausencia se muestra como «Sin información de almuerzo»; si un servidor anterior ignora el filtro remoto y devuelve datos sin ese campo, se advierte que el filtro no está confirmado. No se asignan false, null o una hora ficticia.

Esta web administrativa consulta el almuerzo. Iniciarlo y finalizarlo corresponde exclusivamente al motorista en su aplicación: no se agregan POST de almuerzo, cambios de estado para simular el regreso ni creación de jornadas desde el panel. El corte de las 22:00 y su zona operativa los establece Django; los errores del servidor conservan el tratamiento existente. La entrega 0.44.0 confirma que la migración de almuerzo ya se aplicó externamente. El equipo del backend debe verificar la publicación de 0.42/0.43 y su mantenimiento en Render.

### Configuración del mapa

La ruta `/monitorear` consume `GET /api/v1/seguimiento/motoristas/` para jornadas vigentes, con o sin servicios y durante pausa/almuerzo. Requiere `repartidor.ver_ubicacion` con alcance de empresa completa o global; una sucursal no habilita el mapa de la flota. Corporate fija la empresa del perfil; Network global consulta sin `empresa_id`, porque ese parámetro no está admitido en su flota compartida.

Se cargan todas las páginas antes de reconciliar marcadores, sin seguir URLs externas. Los motoristas que desaparecen del listado completo se retiran del mapa; null no se transforma en coordenadas 0/0. Se admiten puntos no operativos, que representan espera o almuerzo sin afirmar kilómetros de servicio. Se muestran servicios activos, jornada, antigüedad y precisión. Se respetan `estado_ubicacion`, `ubicacion_vigente` y los umbrales del servidor; una captura antigua o de baja precisión se distingue visualmente de una reciente.

La actualización usa `intervalo_actualizacion_segundos` del servidor (20 en el ejemplo), sin solapar ciclos y pausándose al ocultar la pestaña, salir o fallar. La edad parte del valor del servidor y avanza con tiempo monotónico, sin depender del reloj civil del equipo. Un 403/404 no vuelve al seguimiento anterior por solicitud. La ficha solicita contacto, vehículo, carga y solicitudes únicamente al seleccionar, si la cuenta tiene `repartidor.ver` y/o `solicitud.ver`, respectivamente. Se conservan los permisos separados: solo ubicación no exige lectura de todos los pedidos.

No se dibujan recorridos ni se solicitan rutas, geocodificación o Fleet Engine. El código móvil no se modifica: para posiciones recientes durante espera/almuerzo, el móvil debe mantener su captura y envío de GPS según `seguimiento_jornada`. Según la entrega, el equipo del backend debe publicar 0.45.0 en Render para habilitar el endpoint nuevo. El frontend de esta adaptación permanece local.

Configurar en `.env.local`:

```dotenv
VITE_GOOGLE_MAPS_API_KEY=clave_web_de_google_maps
VITE_GOOGLE_MAPS_MAP_ID=
```

Crear una clave web independiente de la móvil y limitarla a **Maps JavaScript API** y a los sitios permitidos. Producción: `https://frontend-web-eight-self.vercel.app/*`; desarrollo: `http://127.0.0.1:5173/*` o el puerto usado. Para la prueba de navegador real se utiliza `http://127.0.0.1:5174/*`. El Map ID propio permite personalizar el mapa; si está vacío se usa `DEMO_MAP_ID`. La clave web se incorpora al cliente Vite y debe restringirse por sitio y API; no es una credencial del backend. El uso puede generar cargos en Google Cloud. Para prototipos Google ofrece una [Maps Demo Key](https://mapsplatform.google.com/maps-demo-key?utm_campaign=gmp_git_agentskills_v1), con límites propios y sin uso productivo.

Para una futura publicación, configurar también `VITE_GOOGLE_MAPS_API_KEY` y, si corresponde, `VITE_GOOGLE_MAPS_MAP_ID` en el entorno de producción de Vercel y volver a compilar. `.env.local` no se publica como configuración de la plataforma. El encabezado `Referrer-Policy` permite enviar únicamente el origen a Google para validar la restricción de sitios web. Se conserva la atribución del mapa y el acceso a los términos y privacidad de Google.

Las pruebas habituales simulan el servicio de mapas y utilizan una clave ficticia; ejecutan el SDK React real y no consumen cuotas de Google. Para una comprobación opcional del mapa real, con GPS ilustrativo de la API de prueba:

```powershell
$env:VITAGO_MAPA_REAL = '1'
npx playwright test tests/e2e/monitoreo.spec.ts --grep 'Google Maps real'
Remove-Item Env:VITAGO_MAPA_REAL
```

Esta comprobación requiere clave local y referente autorizado. Deshabilita trazas y capturas automáticas para no guardar URLs con la clave. Ninguna prueba modifica la base operativa.

## Verificación

La [auditoría web del 3 de noviembre](deploy/AUDITORIA_WEB.md) registra mediciones antes/después con las skills de rendimiento y accesibilidad: carga de pantallas por demanda, marca optimizada, compresión de assets, mejoras de fuentes y correcciones accesibles. Las cifras son de laboratorio local, separadas de la experiencia de usuarios reales.

```powershell
npm test
npm run build
npm run test:e2e
npm run format:check
```

Las pruebas cubren contratos, permisos, errores, paginación y operaciones administrativas. Los escenarios de sesión sirven una compilación estática y acceden a una API HTTP de prueba en otro origen: comprueban CORS, Bearer, recuperación, renovación, salida y cambio de contraseña sin cookies ni servidor de sesiones. Las pruebas de escritura no modifican bases operativas.

La adaptación 0.41.0 pasó **40 pruebas unitarias y 50 escenarios de navegador**, además de compilación y formato. Se comprueban permisos de empresa/sucursal/red, configuración compartida, rechazo del PATCH individual, actualización de lecturas, errores por campo y capturas a 1440, 768 y 375 píxeles.

La revisión responsive recorre el acceso y 17 pantallas administrativas en diez anchos entre 320 y 2560 píxeles, con nombres y correos largos. Incluye orientación horizontal, controles táctiles, teclado, cambio de tableta a escritorio y texto del sistema ampliado. Se ejecuta con `npx playwright test tests/e2e/responsive.spec.ts`; genera capturas en `artifacts/responsive/`. Son pruebas en Chrome con tamaños y entrada táctil simulados, usando una API aislada.

Las capturas en `artifacts/` contienen datos de prueba. El panel está publicado en Vercel y se comprobó que Django responde a salud, perfil sin sesión y login vacío con CORS correcto. El acceso administrativo y las escrituras con datos reales requieren una cuenta autorizada; las pruebas de formularios utilizan una API aislada. Ver [diagnóstico de conexión](./deploy/README.md).

Para revisar la compilación localmente:

```powershell
npm run build
npm run preview
```

Corporate y Network mantienen dominios, bases, sesiones y configuración independientes. Se conserva la identidad Corporate, con la marca del móvil, Manrope y DM Sans y alternativas locales. Ver [revisión](./REVISION_FRONTEND.md).

### Validación de 0.43.0–0.44.0

71 pruebas unitarias y 53 escenarios distintos de navegador aprobados en esta adaptación, con API y mapa simulados. Se verifican alta solo tubos/solo frascos, carga vacía, conservación de históricos, regularización después de recoger, límites Corporate/Network, disponibilidad por ambos conteos, 400/409, recuperación 503 en login/perfil/consulta/escritura/GPS y diseño responsive. Compilación y formato correctos. Google Maps real queda para la prueba autorizada en Vercel. Cambios locales, sin publicación ni Git.

### Empresa automática en Corporate

Corporate utiliza siempre la empresa del perfil para consultar motoristas, almuerzos, resúmenes, solicitudes, flota, sucursales, ubicaciones y límites. No muestra «ID de empresa» ni controles para cambiarla; el directorio de empresas se sustituye por «Mi empresa». Un `empresa_id` ajeno en la URL no cambia el contexto. Los filtros de Corporate no agregan ese identificador a sus URLs. Monitorear consulta la empresa propia y descarta motoristas/solicitudes de otras empresas en la respuesta.

La selección entre empresas queda reservada al rol de administración Network `OPERADOR_RED`. El backend conserva la autorización y el alcance definitivos; no se modifican permisos ni roles desde esta adaptación.
