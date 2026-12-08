# Contratos del panel web comprobados

## Fuente

Los endpoints de Django siguen `VITAGO_API_FRONTEND.md`. Para completar el JSON no ejemplificado de roles asignables se leyeron, sin modificar, `../backend/apps/usuarios/vistas.py` (`VistaRolesAsignables.get`) y `../backend/apps/usuarios/serializadores.py` (`SerializadorRolAsignable`).

`GET /api/v1/usuarios/roles-asignables/` devuelve un objeto con `resultados`, sin paginación. Cada rol tiene `codigo`, `nombre`, `descripcion`, `permite_alcance_global`, `permite_alcance_empresa` y `permite_alcance_sucursal`. La interfaz consulta este catálogo para el alcance seleccionado y nunca fija los roles que puede delegar un administrador.

El restablecimiento está comprobado en `VistaRestablecimientoContrasena` y `restablecer_contrasena_usuario`. Usa `POST /api/v1/usuarios/{id}/restablecer-contrasena/` con `contrasena_temporal`, valida la política de Django y revoca las sesiones. Con `notificar_por_correo: true`, la web usa `email_sent` para mostrar si SMTP aceptó el aviso. Si falla el aviso, se confirma el cambio de contraseña por separado.

El candado del directorio abre una confirmación con el correo de la cuenta. Para una cuenta activa dentro del alcance administrativo, la web solicita el enlace con `POST /api/v1/autenticacion/recuperar-contrasena/`. El `202` es un acuse genérico y la interfaz indica que el enlace llegará si la cuenta admite recuperación. El usuario elige la nueva contraseña mediante el enlace.

## Autenticación directa en Django

El cliente único es `src/api.ts`. No existe un adaptador de sesiones del panel, no se crean rutas `/web/sesion` y no hay traducción de cookies a JWT. El navegador consulta el origen `VITE_API_URL`, agrega las rutas oficiales `/api/v1/` y omite las cookies.

| Endpoint de Django                                       | Comportamiento del cliente                                                                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/autenticacion/iniciar-sesion/`             | Envía `{correo, contrasena}` y valida el par JWT y las expiraciones de la respuesta oficial.                                                                                          |
| `POST /api/v1/autenticacion/renovar/`                    | Envía `{token_refresco}` sin Bearer y sustituye conjuntamente el access y el refresh token.                                                                                           |
| `GET /api/v1/usuarios/mi-perfil/`                        | Recupera perfil y permisos con el Bearer vigente después del acceso y al recargar.                                                                                                    |
| `POST /api/v1/autenticacion/cerrar-sesion/`              | Envía Bearer, sin cuerpo; ante 204 elimina credenciales y perfil locales.                                                                                                             |
| `POST /api/v1/autenticacion/cerrar-todas-las-sesiones/`  | Django revoca las sesiones y el panel elimina las credenciales locales tras el éxito.                                                                                                 |
| `POST /api/v1/autenticacion/cambiar-contrasena/`         | Mi cuenta envía la contraseña actual y la nueva con Bearer. El panel cierra la sesión local tras un `204`.                                                                            |
| `POST /api/v1/autenticacion/cambiar-contrasena-inicial/` | Ante el `403` de cambio obligatorio, pide la temporal nuevamente y envía correo y ambas claves sin Bearer. Tras el `204`, el usuario vuelve a iniciar sesión con su clave definitiva. |
| `POST /api/v1/autenticacion/recuperar-contrasena/`       | Envía solo el correo, sin Bearer, y muestra el acuse genérico `202`.                                                                                                                  |
| `POST /api/v1/autenticacion/confirmar-recuperacion/`     | Envía los datos del enlace y la nueva contraseña sin Bearer. El formulario se muestra después de borrar el fragmento. Tras un `204`, se abre el inicio de sesión.                     |

La clave `vitago:corporate:<origen-backend>:sesion` en `sessionStorage` contiene únicamente los campos validados de `tokensSchema`. No contiene contraseña, perfil ni permisos. `localStorage` no almacena tokens. Si el almacenamiento está bloqueado, se conserva solo en memoria.

Las expiraciones recibidas coordinan la renovación; no hay duraciones JWT fijadas en el frontend. Las peticiones concurrentes de la pestaña comparten una renovación. GET puede repetirse una vez después de un 401; POST, PATCH y DELETE no se repiten automáticamente. Un 403 o 409 conserva los errores del backend y no dispara renovación. Los fallos de renovación eliminan las credenciales, salvo el 503 identificado de recuperación operativa, que conserva la sesión durante Retry-After.

El cliente rechaza rutas ajenas y redirecciones. Las imágenes privadas se descargan con Bearer, se valida el MIME y se liberan los object URLs al dejar de utilizarlos. La salida local invalida también las respuestas y renovaciones pendientes, para que no restauren una sesión finalizada ni borren un acceso nuevo.

## Administración ampliada · 2026-10-28

Se verificaron por lectura los endpoints de organizaciones, ubicaciones y flota, además de `SerializadorCreacionSolicitud` y `SerializadorArticuloCreacion`. No se modificó Django.

- Las solicitudes nuevas usan `opciones-creacion/`, `tipos-servicio/` y `POST /api/v1/solicitudes/`. Desde 0.44.0 se envían `cantidad_tubos` y `cantidad_frascos`, ambos enteros no negativos y con carga no vacía; no se envía `articulos`. El origen y destino enviados son IDs de ubicación, mientras que `sucursal_id` procede del origen autorizado. Los especiales solo se ofrecen cuando Django los incluye y autoriza; no se envía un destino registrado para ellos.
- El detalle de una solicitud muestra `diagnostico_asignacion` cuando Django lo devuelve. El resumen del motorista y la ficha de Monitorear muestran `proxima_parada` del detalle administrativo. La distancia en línea recta aparece únicamente si la respuesta incluye un valor.
- **Por atender → Sin asignar** consulta `GET /api/v1/solicitudes/pendientes-asignacion/` para usuarios con permisos de consulta y asignación. Django pagina, ordena la espera y aplica los filtros de empresa, sucursal y demora. Los avisos `DEMORA_ASIGNACION` y el contador de no leídos se actualizan desde la bandeja de notificaciones.
- La ubicación manual usa `origen: REGISTRADA_USUARIO`, país de la empresa cuando se puede consultar, tipo del catálogo y coordenadas con seis decimales. Su alta requiere `ubicacion.crear`. La aprobación requiere `ubicacion.aprobar` y llama a la ruta con `ubicacion.id`, no con el ID de la relación. El estado devuelto por Django determina la aprobación efectiva.
- Las empresas exponen GET de lista y detalle; las sucursales admiten GET y POST. No existen POST/PATCH de datos generales de empresa ni PATCH de sucursales. Las ubicaciones admiten edición general mediante `PATCH /api/v1/ubicaciones/{ubicacion_id}/`. Desde el contrato del 6 de noviembre, Vehículos es solo consulta: su POST/PATCH responde 405 y la creación o edición de la motocicleta usa el objeto `vehiculo` dentro del POST/PATCH de motoristas. El permiso `empresa.administrar` por sí solo no añade operaciones distintas; 0.41.0 sí ofrece el subrecurso de límites de motoristas.
- La capacidad operativa sigue calculándose en Django; no se envía `capacidad_carga_kg`.

## Límites compartidos · 0.41.0

Se incorporó el contrato adjunto actualizado el 28 de octubre de 2026. El panel elimina el formulario y todas las escrituras de límites mediante `PATCH /api/v1/repartidores/{id}/`.

- Corporate utiliza GET/PATCH de `organizaciones/empresas/{empresa_id}/limites-motoristas/`. Se valida el `empresa_id` devuelto y se requiere alcance completo de empresa o global para ofrecer edición, además de `empresa.administrar`. Django mantiene la autorización definitiva.
- Un resultado `alcance: RED` redirige la consulta al subrecurso general `organizaciones/configuracion/limites-motoristas/`. Nunca se aplica PATCH de empresa para cambiar la red. La edición general exige `configuracion.administrar` y un rol con alcance GLOBAL; los administradores de clientes solo consultan.
- Los schemas aceptan enteros positivos de tubos hasta 2147483647 y solicitudes entre 1 y 5, diferenciando EMPRESA/RED. El formulario admite motivo opcional hasta 1000 caracteres y envía ambos límites. Se muestra la respuesta validada, sin calcular ni redistribuir cupos en el cliente.
- Se invalidan consultas activas relacionadas al guardar; los cupos individuales de listados y resúmenes continúan siendo los calculados por Django. Las vistas que se abren después hacen GET nuevos. El perfil JWT y las credenciales no cambian.
- El nuevo atributo `limites_motoristas` de las empresas es opcional al leer directorios para conservar consulta con despliegues anteriores. No se sustituye por 20/5 si falta. El endpoint de configuración sí debe responder con el contrato completo; 404 muestra indisponibilidad explícita sin fallback individual.

En esta adaptación del frontend no se aplicaron migraciones, cambios de backend/móvil, modificaciones de entorno ni publicaciones. La entrega posterior del contrato 0.42.0 confirma que el equipo del backend ya aplicó `organizaciones.0003_limites_motoristas_compartidos` externamente y publicó 0.41.0; no se repite esa operación desde esta web.

## Alta y edición de ubicaciones

**Clínicas de referencia** se habilita como modalidad al devolver `CLINICA_REFERENCIA` en `GET /api/v1/solicitudes/opciones-creacion/`. El frontend presenta los orígenes y destinos autorizados de esa respuesta. Envía `origen_id` y `destino_id` de las ubicaciones y `sucursal_id` del origen. Para habilitar una clínica como destino, se registra o reclasifica con el tipo `CLINICA_REFERENCIA` y se aprueba su uso como destino en la misma empresa.

El selector de modalidades usa el catálogo devuelto por Django. Un gerente con alcance de sucursal recibe `ENTRE_SUCURSALES`. Django filtra los destinos aprobados del mismo país y departamento. El formulario selecciona prioridad `NORMAL` por defecto.

**Ubicaciones y sucursales** reúne los directorios y sus formularios en `/ubicaciones`. Cada directorio requiere su permiso de lectura. **Crear ubicación** es la única opción de alta del panel y usa `POST /api/v1/ubicaciones/`. Cuando el tipo del catálogo tiene `codigo=SUCURSAL`, el formulario incluye `sucursal` con el código y correo opcionales, o `{}` si se dejan en blanco. La confirmación usa la sucursal devuelta en el `201`, que admite `codigo: null`. Los demás tipos omiten el bloque. Django conserva el POST anterior de sucursales para clientes que ya lo integraron.

El panel integra `PATCH /api/v1/ubicaciones/{ubicacion_id}/` con el ID interno de la ubicación y `empresa_id` como contexto obligatorio. Envía únicamente los campos modificados, conserva `null` para limpiar los opcionales y valida localmente el horario como objeto JSON. Nombre, tipo, dirección, geografía, coordenadas, teléfono, contacto, horario e instrucciones se administran en un formulario separado de la autorización por empresa.

La autorización continúa usando `PATCH /api/v1/ubicaciones/{ubicacion_id}/autorizacion-empresa/{empresa_id}/`; no mezcla `estado`, `permite_origen` ni `permite_destino` con los datos generales. Ambos formularios se despliegan bajo la fila seleccionada. Corporate conserva el país de su empresa; Network puede proporcionar otro ID de país porque el contrato no publica un catálogo general de países. La autorización definitiva, las ubicaciones compartidas y los alcances permanecen en Django.

## Alta integral de motorista y motocicleta · 2026-11-06

`POST /api/v1/repartidores/` crea la cuenta, su rol operativo y el perfil en una sola operación. El frontend envía `usuario` para una cuenta nueva o `usuario_id` para completar una cuenta activa de motorista. El departamento es obligatorio en ambos casos. Corporate envía `empresa_id` y Django obtiene el país correspondiente. Network envía el país de operación.

Un administrador global de plataforma sin empresa asignada y con permisos de motoristas, flota y consulta de empresas puede elegir una empresa Corporate activa para el alta. El resto del flujo Corporate continúa usando la empresa del perfil.

La motocicleta es opcional. El frontend envía en `vehiculo` los datos ingresados y omite el objeto con la sección vacía. Django admite una moto con `placa: null` y `estado: "INACTIVO"`. La ficha de Motoristas muestra «Placa pendiente». Registrar la primera placa conserva el ID de la moto. La disponibilidad para asignaciones proviene de Django y se calcula con las condiciones operativas del perfil y su jornada.

Para solicitantes Corporate y externos, **Crear usuario** y **Asignar rol** exigen una sucursal activa del alcance autorizado. Envían `tipo_alcance: "SUCURSAL"`, `empresa_id` y `sucursal_id`. El historial sigue mostrando los alcances anteriores.

`PATCH /api/v1/repartidores/{repartidor_id}/` integra los datos personales autorizados, la activación y `vehiculo`. Editar los datos personales de un perfil sin moto o con placa pendiente omite `vehiculo` si no se editó la moto. Cambiar una placa ya registrada crea un reemplazo. El estado de las motos con placa se administra aquí y puede combinarse con la desactivación del perfil. Cobertura, operación y cupos siguen en sus endpoints separados. Los nombres y teléfono solo se ofrecen con `usuario.administrar`; los datos de la moto requieren `vehiculo.administrar`.

El frontend consulta y gestiona la motocicleta mediante `/api/v1/repartidores/`. La ruta web `/vehiculos` lleva a `/motoristas`. Los errores 400/409 anidados (`usuario.correo`, `vehiculo.placa`, `vehiculo.anio`, `vehiculo.estado`) se muestran junto al campo correspondiente y no se transforman en fallos de conexión.

## Almuerzo administrativo · 0.42.0 · 2026-10-29

Se incorporó el contrato adjunto completo. `GET /api/v1/repartidores/?en_almuerzo=true/false` mantiene `repartidor.ver`, los alcances existentes, el filtro de empresa y la paginación en español. El directorio envía ese parámetro; Monitorear filtra los registros autorizados ya consultados.

Los schemas conservan `en_almuerzo` y `almuerzo_iniciado_en` como booleano y fecha ISO 8601 nullable, respectivamente. Ambos son opcionales para poder consultar despliegues anteriores a 0.42.0: su ausencia significa información no disponible, sin sustituirla por false/null. Un estado `PAUSED` no prueba que exista un almuerzo. La UI utiliza el indicador explícito y conserva el offset horario recibido.

El panel no llama a `jornadas/{id}/almuerzo/iniciar/` o `finalizar/`: están reservados al propietario de la jornada. Tampoco simula regreso mediante PATCH operativo ni crea jornadas adicionales. Las reglas de corte, disponibilidad y asignación corresponden al servidor; no se ejecutan cierres desde el reloj de la web. No se cambian permisos ni roles.

La entrega del 30 de octubre confirma la aplicación externa de `jornadas.0004_horario_diario_almuerzos`; se actualiza el diagnóstico anterior. La publicación y el mantenimiento del servidor se verifican por separado por el equipo del backend.

## Publicación estática

La salida es `dist/`, servida por Vercel o Nginx en Docker. Node se utiliza como herramienta de compilación y pruebas, sin proceso del panel en producción. En la conexión directa, Django debe autorizar el origen del panel. El frontend no agrega permisos CORS ficticios.

Vite ofrece un proxy durante desarrollo. Compose local usa Nginx para reenviar `/api/v1/` a Corporate8001 conservando Bearer, sin cookies ni gestión propia de sesiones. Vercel y la imagen predeterminada de producción consultan directamente Django. La configuración local se documenta en deploy/DOCKER.md.

## Tubos/frascos y recuperación · 0.43.0–0.44.0 · 2026-10-30

- POST de solicitudes: dos conteos explícitos 0..2147483647, al menos uno positivo. Sin formulario ni payload de artículos. La respuesta normal mantiene la asignación decidida por Django.
- Detalle: `articulos_historicos` de solo lectura, conservando referencia, condición y notas. La lectura antigua `articulos` se acepta como historial durante la transición, nunca como conteos ni entrada de creación.
- El detalle usa `puede_editar_carga` para mostrar **Editar carga**. Si el campo falta, la vista conserva la regla administrativa anterior. Crear solicitud admite el número de órdenes como entero opcional de 1 a 2147483647. Antes de recoger, se puede corregir de forma independiente con `PATCH /api/v1/solicitudes/{id}/carga/` y el motivo. El historial muestra el cambio y el número queda fuera de los cupos. Después de recoger, la regularización administrativa se limita a los tubos y frascos sin declarar.
- Disponibles: query de tubos y frascos, incluidos ceros explícitos. No se ofrecen asignaciones con una carga sin registrar. La validación definitiva de cupos, GPS y alcance sigue en Django.
- Límites: se incorpora `limite_frascos` al mismo GET/PATCH compartido, permisos y alcance EMPRESA/RED existentes. No se agregan límites al perfil individual. Campos nuevos de lectura opcionales por despliegue pendiente, sin valores por defecto.
- Motoristas, Monitorear y resúmenes: conservan campos de frascos independientes de tubos. Los históricos null y la ausencia de campos se muestran como «No registrado». Los resúmenes muestran conocidos y operaciones sin cantidad por separado.
- 503 `CIERRE_OPERATIVO_PENDIENTE`: mensaje de preparación, plazo monotónico de Retry-After, reintento manual después de la espera, bloqueo temporal compartido de peticiones y conservación de JWT ante la renovación temporalmente indisponible. No se repiten POST/PATCH automáticamente.

La entrega posterior 0.45.0 confirma que `organizaciones.0004_tubos_frascos_sin_articulos` y `solicitudes.0009_tubos_frascos_sin_articulos` ya están aplicadas externamente y 0.44.0 está publicado en Render. No se verifican ni ejecutan migraciones externas desde este proyecto. El nuevo endpoint 0.45.0 todavía requiere publicación del backend. Las pruebas de la web usan respuestas simuladas, sin consultas ni escrituras contra Render o Google.

## Acceso administrativo a almuerzos · 2026-10-30

Se añade `/almuerzos`, accesible desde menú y Administración con `repartidor.ver` y la protección administrativa existente. Usa el mismo GET paginado de motoristas, filtro `en_almuerzo`, empresa y perfil; muestra estado actual y hora de inicio conservando su offset. No exige permisos de reportes ni de seguimiento GPS. Los datos ausentes permanecen desconocidos y se advierte si el servidor no confirma el filtro. No incorpora escrituras ni acciones de jornada/almuerzo; no se cambia el backend.

## Empresa fija para Corporate · 2026-10-30

La UI permite elegir `empresa_id` solo al rol `OPERADOR_RED` de Network, identificado en el contrato de flota. Un alcance GLOBAL de Corporate no habilita el selector. Corporate toma el ID de `perfil.empresa`, ignora empresas ajenas solicitadas en la URL y muestra el nombre de su empresa. Los endpoints y sus permisos no cambian. El monitoreo añade el filtro autorizado a directorio y solicitudes, y excluye registros de otra empresa antes de consultar GPS. Las comprobaciones se realizan con API simulada, sin modificar backend ni datos operativos.

## Seguimiento por jornada · 0.45.0 · 2026-10-30

- Fuente exclusiva de posiciones: GET paginado `seguimiento/motoristas/`, con `repartidor.ver_ubicacion` y alcance EMPRESA completo o GLOBAL. Network exige GLOBAL; una sucursal no habilita el seguimiento general.
- Corporate añade su empresa del perfil y excluye registros ajenos; Network no envía `empresa_id`. No se reutiliza el GPS por solicitud como fallback ni una jornada anterior.
- El listado completo incluye espera, pausa, almuerzo y servicios, incluso con `es_operativo=false`. La ausencia del motorista en un ciclo completo retira el marcador. Ubicación y antigüedad null se conservan como ausencia.
- Parseo de decimales como cadenas, metadatos y cinco estados de calidad. Edad y frescura se anclan en `hora_servidor`/`antiguedad_segundos` y tiempo monotónico local; se aplican umbrales configurados y no el reloj civil del navegador. Se rechazan coordenadas fuera de rango, capturas anteriores a la jornada, futuras frente al servidor y flags de vigencia incompatibles.
- Se respeta `intervalo_actualizacion_segundos`, se detiene ante error/ocultación y no se reconcilian páginas parciales. No se repiten escrituras: el mapa solo consulta.
- La ficha amplía perfil/carga con `repartidor.ver` y solicitudes con `solicitud.ver`, solo al seleccionar; comprueba identidad, empresa y asignación devueltas. La lectura de GPS no depende de esos permisos adicionales.

Sin migraciones ni cambios del móvil. El contrato indica que el código 0.45.0 aún debe publicarse en Render y que la captura continua de jornada corresponde a la integración móvil. La clave de Maps JavaScript API, Map ID, SDK React y restricciones existentes se conservan. Se consultaron las guías actuales de React/Advanced Markers y compliance-review de Google; no se copiaron fragmentos de sus ejemplos ni se añade una API de rutas.

## Evidencias y retención · 0.46.0 · 2026-11-02

Se sincroniza el contrato con el adjunto del 31 de octubre. Frente al documento local encontrado, el adjunto solo retira una nota de estado de integración añadida al encabezado; no cambia endpoints, JSON ni permisos. El estado del trabajo del frontend se registra aquí y en REVISION_FRONTEND.md, separado del contrato oficial.

- `imagen_expira_en` e `imagen_eliminada_en`: ISO 8601 nullable, opcionales para despliegues anteriores; representación conservando el offset recibido. No se calcula la retención con Date.now ni se supone una ventana de 60 días.
- `archivo_disponible`: decisión del backend. La ausencia sin eliminación informada se presenta como imagen no disponible; la eliminación informada o HTTP 410 confirman la retención. La hora del cliente no identifica el motivo de ausencia.
- GET privado de archivo: binario con Bearer; 404 y 410 se distinguen y conservan los metadatos. Se confirma el estado en la fila, no se renueva ni borra la sesión por 410 y no se repite la descarga automáticamente.
- El cliente acepta FormData sin fijar Content-Type JSON o un boundary manual. El navegador serializa multipart; el backend codifica la foto. No se crea una interfaz nueva de carga operativa ni se escribe contenido Base64 en logs o modelos de listado.
- Object URLs efímeros: liberación al cerrar, cambiar página, cambiar solicitud o desmontar la vista. La selección solo se muestra si pertenece a los resultados actuales y el servidor indica disponibilidad.

El adjunto deja pendientes publicación de 0.46 en Render y verificación/recuperación de seis originales externos; no se afirman recuperados. No se ejecutan migraciones, importaciones, purgas ni comprobaciones contra la API/base real desde la web.

## Reportes descargables y avisos · 0.47.0–0.50.0 · 2026-11-03

Se sincroniza la copia del contrato con el adjunto completo 0.50.0. El endpoint público salud/disponibilidad de 0.47 es opcional para diagnóstico; no se incorpora como requisito de login. Las notas 0.48/0.49 describen el Docker del backend y no sustituyen los dos Compose del frontend ni cambian su empresa, JWT o URL.

- Resúmenes añade un formulario independiente de descarga mediante GET /api/v1/reportes/motoristas/descargar/, formato xlsx o pdf, fechas opcionales, motorista y activo opcional. Omitir activo incluye inactivos; omitir fechas delega el día al servidor. No se envían paginación ni zona/hora del navegador y no se reconstruye el reporte con filas de la tabla.
- Se requieren los cinco permisos de reporte existentes y alcance administrativo suficiente. Corporate conserva su empresa del perfil, sin selector de empresa; el operador global Network omite empresa_id para la flota compartida. El alcance de sucursal no ofrece exportar el historial completo. Los permisos efectivos y cada resultado los autoriza Django.
- La respuesta es binaria, con Bearer y Accept del formato elegido. Se valida MIME, se conserva el nombre expuesto mediante Content-Disposition (incluido UTF-8), se eliminan rutas/caracteres de nombre inseguros y se utiliza un nombre seguro si falta el encabezado. PDF/Excel no pasan por JSON ni se generan con datos locales. Los errores 400/403/404/503 sí se procesan como JSON, conservando campos y sesión; GET puede renovar una vez ante 401. No se descargan errores como archivos.
- El formulario conserva filtros tras errores, respeta Retry-After del cierre pendiente, impide descargas simultáneas y cancela al salir. Los object URLs se liberan al reemplazar, al desmontar o después de iniciar la descarga.
- Monitorear consulta en paralelo las notificaciones propias y su conteo, paginadas, sin filtro de otras cuentas. Reemplaza resultados al actualizar, abrir avisos, volver a la pestaña o recuperar red; el ciclo automático sigue la actualización del monitoreo. Deduplica por ID. Marcar leído usa el POST oficial sin cuerpo ni reintento automático. Un 404 retira el aviso mediante una consulta nueva.
- Se reconoce DESVIACION_RUTA en avisos y en el historial de solicitudes. Los enlaces se limitan a la ruta interna que corresponde a solicitud_id; no se abren enlaces profundos móviles ni rutas externas. Se conserva el offset de la fecha enviada.
- El listado administrativo de notificaciones no expone finalizada_en ni un estado de desvío vigente. La web muestra «Desvío reportado» y explica esa limitación; marcar leído no significa regreso a la ruta. No se calcula desviación con coordenadas del mapa ni se consulta mi-ruta, configuración GPS o recepción de registros, reservados al motorista. No se agregan trazados, APIs Google, FCM ni comparación histórica de kilómetros.

La entrega menciona migraciones y publicación del backend 0.50; no se ejecutan desde el frontend. Las comprobaciones de esta adaptación usan API/Maps simulados y archivos ilustrativos, sin exportar información operativa ni autenticar una cuenta real. Publicar el backend en Render y verificar los formatos reales allí corresponde a su despliegue.

## Departamento fijo de operación · 0.51.0 · 2026-11-03

Se sincroniza íntegramente el contrato adjunto 0.51.0. El DTO de motorista conserva país, departamento y cobertura configurada. Se admiten respuestas anteriores sin esos campos, mostrándolas como información desconocida; no se confunden con perfiles pendientes ni se habilitan como candidatos.

- `GET /api/v1/repartidores/departamentos/`: sugerencias opcionales de orígenes autorizados. Corporate envía su empresa del perfil sin mostrar su ID; Network global omite empresa. Se permite departamento manual y se acepta una lista vacía, sin geocodificación ni catálogo nacional inventado.
- `PATCH /api/v1/repartidores/{id}/cobertura/`: departamento y motivo; Network añade país explícito, Corporate lo delega a su empresa. Se valida longitud y se comprueba identidad/empresa de la respuesta completa antes de anunciar éxito. Se refresca el directorio y se invalidan consultas de motoristas.
- Perfiles con servicios activos: se informa el bloqueo antes de mostrar el formulario. También se conserva el formulario ante el 400 del servidor si el estado cambió después de abrirlo. Errores por campo o 403/404 permanecen errores de API, sin reintentos automáticos de escritura.
- Listado: filtros de país, departamento y cobertura, manteniendo paginación y alcance. El directorio señala perfiles pendientes; Monitorear muestra el departamento solo desde el objeto completo de motorista.
- Alta: cobertura opcional, con advertencia expresa cuando queda pendiente; usuarios/vehículos Corporate de la misma empresa o flota Network global con empresa null. No se alteran límites o estados para habilitar artificialmente al motorista.
- Candidatos de asignación y reasignación: `GET /api/v1/repartidores/disponibles/?solicitud_id={id}`, más paginación. No se envían cantidades o empresa para reemplazar la selección del backend. Se conserva su orden; 200 vacío, 403 y 404 no provocan consultas de una flota alternativa. El servidor vuelve a validar la asignación.

La migración `repartidores.0005_cobertura_departamento` y la publicación del backend 0.51 en Render corresponden al backend y no se ejecutan aquí. No se deduce cobertura del GPS, no se modifican servicios asignados ni se añaden llamadas a Google.

## Legibilidad de reportes · 0.52.0 · 2026-11-04

Se sincroniza el contrato adjunto completo 0.52.0. Conserva endpoint, filtros, permisos, MIME, nombre y descarga binaria mediante Bearer. El ajuste de altura/columnas de Excel y los encabezados/fuentes Unicode de PDF pertenecen al generador del backend; el frontend conserva intactos los bytes del archivo.

Ante `400` con `formato` como cadena se muestra el mensaje íntegro, incluida la recomendación de PDF. El selector mantiene su nombre accesible «Formato», enlaza el mensaje mediante aria-describedby y expone aria-invalid. El enlace del resumen de errores enfoca ese selector. El administrador puede elegir PDF y volver a descargar con las mismas fechas, motorista, estado y empresa autorizada. No se cambia de formato ni se inicia otra descarga automáticamente.

Dos pruebas de navegador reproducen exactamente los errores del contrato: altura máxima y 32767 caracteres por celda. Verifican ausencia de archivo ante 400, selección por teclado, conservación de todos los filtros y Bearer, bytes/nombre de la respuesta PDF y retirada del error al completar la descarga. API y archivos ilustrativos: no se afirma haber verificado la maquetación del generador ni el despliegue en Render.

## Rendimiento interno del backend · 0.53.0 · 2026-11-04

Se sincroniza el contrato adjunto 0.53.0. Esta versión optimiza consultas y generación de Excel/PDF dentro de Django, sin cambiar endpoints, modelos, JSON, permisos, filtros, fechas, límites, MIME o nombres de archivo. Por ello el frontend conserva exactamente sus llamadas y componentes actuales.

Las cifras de rendimiento pertenecen a mediciones locales del backend con datos ficticios; no se presentan como tiempos garantizados de la web ni se replican en el navegador. El frontend sigue tratando las descargas como bytes privados con Bearer, `Cache-Control: no-store, private` en la respuesta del backend y los controles verificados en 0.52. Para obtener la mejora en el servicio público debe desplegarse el backend 0.53 en Render.

## Consultas y captura GPS cercana · 0.54.0–0.55.0 · 2026-11-04

Se sincroniza el contrato adjunto completo. La versión 0.54 optimiza consultas internas de Django sin cambiar endpoints, JSON, permisos, filtros o reglas; el frontend web conserva sus llamadas.

La versión 0.55 añade `captura_cercana` a la configuración GPS y a `mi-ruta`, pero el contrato asigna su consumo expresamente a Flutter: frecuencia del GPS Android, cola de puntos, respuesta 201 y apertura inmediata de evidencia. El panel administrativo no captura ni envía la ubicación del teléfono del motorista y no consume esos endpoints operativos. Por la restricción del proyecto no se modifica el móvil ni se replica esa lógica en la web.

La sección Monitorear continúa leyendo únicamente los endpoints administrativos autorizados, mostrando posiciones confirmadas por el backend. No calcula llegadas, no altera frecuencias, no abre evidencias operativas y no deduce el objetivo desde el mapa. El backend 0.55 y la integración Flutter deben publicarse por separado para cambiar la experiencia del motorista.

## Rendimiento GPS y fotografías · 0.56.0 · 2026-11-04

Se sincroniza el contrato 0.56. Las optimizaciones se ejecutan dentro de Django al reintentar asignaciones por GPS y preparar imágenes Base64. Se conservan endpoints, permisos, JSON, fechas, estados, bytes, retención y límites; la web no requiere nuevas llamadas ni modelos.

El panel continúa descargando evidencias privadas en formato binario con Bearer y object URLs temporales. No convierte fotografías a Base64, no participa en los bloqueos transaccionales y no infiere mejoras de latencia a partir de las mediciones sintéticas del backend. Monitorear conserva posiciones y disponibilidad proporcionadas por la API administrativa.

La captura cercana de 0.55 sigue pendiente en Flutter y no se implementa en este proyecto web. Render necesita publicar el backend 0.56 para obtener estas optimizaciones.

## Resumen periódico y servicios diarios · 0.57.0 · 2026-11-04

Resúmenes reemplaza el rango libre del reporte de motoristas por `periodo`, `mes` y la `quincena` condicional. El formulario exige el mes, omite `quincena` cuando el período es mensual y no envía `fecha`, `fecha_desde`, `fecha_hasta` ni paginación al endpoint `/api/v1/reportes/motoristas/descargar/`.

Se incorpora una sección independiente para `/api/v1/reportes/servicios/descargar/`, con `fecha` obligatoria y filtros opcionales de motorista y estado activo. Ambos flujos mantienen Excel/PDF, validación estricta de MIME, nombre seguro desde `Content-Disposition`, errores JSON por campo, cancelación al desmontar y liberación de URLs temporales.

Corporate adjunta automáticamente la empresa del perfil sin mostrar su ID ni un selector. Network global omite `empresa_id`; el alcance de sucursal no recibe los formularios. Se conservan los cinco permisos de reporte y Django continúa siendo la autoridad final. El resumen JSON diario existente no cambia.

Verificación local: 99 pruebas unitarias aprobadas, compilación de producción correcta y nueve escenarios específicos de navegador aprobados. Cubren mensual/quincenal, servicios por día, bytes y nombres Excel/PDF, filtros prohibidos ausentes, 400/403, MIME inesperado, alternativa PDF, JWT, alcances Corporate/Network, cancelación y anchos de 320/820/1440 píxeles sin desbordamiento ni IDs repetidos.

La integración se presenta en una ruta `/reportes` independiente del resumen JSON diario de `/resumenes`. El menú muestra «Reportes» únicamente cuando el perfil cumple además el alcance completo exigido para descargar; entrar directamente sin ese alcance presenta una denegación local y no solicita archivos. Esta separación de pantallas no modifica el contrato HTTP.
