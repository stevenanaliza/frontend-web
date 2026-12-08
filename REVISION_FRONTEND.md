# Revisión del frontend Corporate · 2026-10-27

## Resultado de esta entrega

Se aplicaron Frontend Design y UI/UX Pro Max. Se conservó la identidad Corporate, se aumentó la legibilidad, se retiraron rótulos ornamentales y se definió el [sistema visual](./design-system/vitago-corporate/MASTER.md). El alcance permanece en el proyecto web.

Los reportes existentes se conservaron y los módulos antes previstos ahora tienen pantallas funcionales:

| Módulo            | Disponible                                                                             |
| ----------------- | -------------------------------------------------------------------------------------- |
| Resúmenes diarios | Filtros, páginas remotas, detalle, actividad histórica, carga actual y temperaturas    |
| Solicitudes       | Grupos por sucursal/persona, grupo sin sucursal, filtros, creador, detalle e historial |
| Evidencias        | Metadatos, temperatura y consulta de imagen protegida por solicitud                    |
| Motoristas        | Directorio, alta de perfil y motocicleta, carga actual y edición autorizada del límite |
| Usuarios          | Alta, detalle, edición, roles delegables, asignación/revocación y contraseñas          |
| Sucursales        | Directorio y alta con ubicación aprobada de la empresa                                 |

## Correcciones de la revisión

- `solicitud.ver` se reconoce como permiso administrativo según la sección 19. `ver_propias` y `ver_asignadas` no permiten entrar por sí solos. El inicio lleva al primer módulo autorizado.
- Rutas y navegación exigen los mismos permisos. Ver motoristas o administrarlos no habilita editar la configuración compartida; ver usuarios no habilita editar cuentas.
- Los filtros y páginas de agrupaciones, solicitudes y evidencias no se envían como parámetros desconocidos a otras API. El grupo sin sucursal utiliza `sin_sucursal=true` y no envía `sucursal_id`.
- Los errores por campo mantienen los valores del formulario y reciben foco; no se repiten automáticamente PATCH/POST.
- Las imágenes privadas se solicitan con Bearer, sin caché, validando JPEG/PNG/WebP y liberando los object URLs. No se usa una URL privada del servidor como imagen pública.
- Se corrigieron identificadores repetidos en los filtros y nombres accesibles ambiguos. La navegación por teclado conserva foco y permite cerrar el menú con Escape.
- Se preservaron null, cero y las cantidades históricas sin declarar. Los artículos descriptivos no se suman a los tubos; los hitos no se suman para fabricar solicitudes únicas.
- Los reportes mantienen su zona operativa recibida. Detalles de solicitudes, roles y evidencias que no publican una zona operativa se etiquetan explícitamente en UTC.

## Evidencia de verificación

- 35 pruebas unitarias aprobadas de contratos, cliente JWT, permisos y reglas de presentación.
- 33 escenarios de navegador aprobados en Chrome, incluyendo compilación estática y API de prueba en otro origen con CORS real.
- Compilación TypeScript/Vite y formato comprobados.
- Capturas de escritorio/tablet inspeccionadas, con comprobación de ausencia de desbordamiento del documento; las tablas conservan su propio desplazamiento.
- Backend real a través del proxy: salud 200; sin credenciales, resúmenes, motoristas, agrupaciones y usuarios 401.

Las pruebas automatizadas de edición modifican únicamente respuestas aisladas dentro de Playwright. No se guardaron cambios en usuarios, límites, solicitudes o evidencias de las bases operativas.

El usuario confirmó una sesión abierta. Computer Use se detuvo al no poder identificar de forma segura la URL de Chrome; no se siguió interactuando con esa ventana, ni se extrajeron sus credenciales. Queda pendiente comprobar visualmente las pantallas nuevas con esa sesión real.

## Flujos completados en esta ampliación

1. Alta de usuarios y gestión de roles. La envoltura y los campos de roles asignables se comprobaron leyendo la vista y el serializador del backend, sin modificarlos. La evidencia se registra en `CONTRATOS_WEB_VERIFICADOS.md`.
2. Restablecimiento administrativo de contraseñas y cambio de la propia cuenta cuando está autorizado por esa misma API. Incluye confirmación de contraseña y cierre de sesiones; no crea una API pública de recuperación inexistente.
3. Alta de sucursales con selector paginado de ubicaciones aprobadas; alta integral de cuenta, perfil de motorista y motocicleta.
4. Asignación/reasignación, corrección de tubos y cancelación de solicitudes con motivo y validación definitiva en Django.
5. Autenticación directa de React a Django mediante JWT, conservando las rutas oficiales y sus errores. El par se guarda en sessionStorage por backend Corporate; la renovación se coordina dentro de la pestaña y las operaciones de escritura no se repiten. La salida o el cambio de contraseña propia eliminan las credenciales; las respuestas pendientes no pueden restaurarlas.
6. Publicación estática en Vercel, con reescritura de rutas React y encabezados en `vercel.json`. Se retiraron el servidor Node de sesiones, las cookies del panel, sus pruebas y las variables privadas asociadas. Node queda como herramienta de desarrollo, compilación y pruebas.

## Dependencias externas y límites restantes

- Validación de datos autenticados reales con la cuenta del usuario: no se completó mediante la herramienta de Chrome por la limitación de identificación de URL indicada arriba.
- El frontend debe publicarse en `https://frontend-web-eight-self.vercel.app`, conectado con `https://vitago-back.interactivecore.app` mediante JWT directo. La publicación del 27 de octubre y sus comprobaciones contra el origen anterior se conservan como evidencia histórica en `deploy/README.md`. Sigue pendiente desplegar el nuevo origen y comprobar una sesión administrativa real.
- Los JWT se guardan en sessionStorage y son accesibles al JavaScript de la aplicación. La recuperación corresponde a la pestaña; no se ofrece la sesión compartida automática del servidor anterior. Si Django revoca otras sesiones, sus siguientes consultas exigirán un nuevo acceso.
- El contrato no ofrece recuperación por correo, cambio personal con contraseña anterior ni edición de sucursales existentes. Esos endpoints requieren ampliación por el equipo del backend; no se han inventado.

## Ampliación administrativa · 2026-10-28

- Entrada Administración con accesos visibles a crear solicitudes, usuarios, sucursales, ubicaciones y motoristas con su motocicleta, según permisos.
- Creación de solicitudes con catálogos de origen/destino por modalidad, servicios, prioridades, cantidad de tubos y varios artículos. El resultado refleja la asignación automática del servidor. Se conservan valores y errores por campo tras un rechazo.
- Empresas con datos de contacto y accesos a sus directorios; ubicaciones con alta manual, país de la empresa, coordenadas y aprobación; flota con directorio y alta independiente de motocicletas.
- Las credenciales, el contrato JWT y los permisos de Django permanecen vigentes. Consultar catálogos operativos no concede acceso administrativo. Los botones de reintento dentro de formularios no disparan su envío.
- Capturas verificadas en escritorio, tablet y teléfono. Compilación, 36 pruebas unitarias y 41 escenarios completos de navegador aprobados; la revisión final de formularios incluye además la regresión del reintento.
- No se modificaron backend ni móvil. La API no ofrece alta/edición de datos generales de empresa ni edición de sucursales. El contrato del 6 de noviembre retira el POST/PATCH independiente de Vehículos y concentra el alta/edición de la motocicleta, el usuario y la activación en Motoristas. La actualización 0.41.0 conserva el subrecurso separado de límites compartidos.

## Adaptación local al contrato 0.41.0

Se sustituyó la edición individual por una pantalla de límites compartidos enlazada desde Administración, Empresas y Motoristas. Corporate utiliza configuración por empresa; Network usa la general tras comprobar el alcance devuelto. La autorización distingue empresa completa, sucursal y permiso global de configuración. Cada motorista conserva su propio cupo calculado.

Se actualizaron los contratos y las pruebas para exigir las nuevas rutas, impedir el PATCH individual, conservar errores 400/403/409, refrescar lecturas y representar un endpoint todavía no disponible. No se usa Git ni se publica esta adaptación. El backend y la migración externa se mantienen fuera del alcance de este trabajo.

Validación final: 40 pruebas unitarias, 50 escenarios de navegador, compilación y formato aprobados. Se inspeccionaron las capturas de límites compartidos en escritorio y teléfono; las pruebas también comprueban tablet y ausencia de desbordamiento del documento. Todas las escrituras se ejecutaron contra respuestas aisladas de prueba.

## Adaptación responsive local · 2026-10-28

- Menú plegable hasta 1024 píxeles, con desplazamiento propio, cierre con Escape, retorno del foco y recuperación del contenido al pasar a escritorio.
- Formularios y filtros en una columna en teléfonos; columnas flexibles, cabeceras y acciones que admiten varias líneas y nombres largos.
- Tablas con desplazamiento horizontal propio. Se corrigió el caption de resúmenes que extendía el ancho del documento y se añadieron regiones accesibles al historial de roles y los artículos declarados.
- Controles de al menos 44 píxeles de alto y campos de 16 píxeles en pantallas pequeñas o con puntero táctil. Márgenes para zonas seguras y acceso desplazable con poco alto disponible.
- Cobertura responsive de 17 pantallas en diez anchos, de 320 a 2560 píxeles, además de navegación táctil, teclado, orientación horizontal y escala de texto del sistema. Capturas en `artifacts/responsive/`.

Validación: 40 pruebas unitarias, diez escenarios de tamaños y 56 escenarios de interacción y regresión aprobados; compilación y formato correctos. Se inspeccionaron capturas de teléfono, tableta, escritorio y horizontal. La simulación se realizó en Chrome con una API de prueba, sin escrituras operativas.

Cambios locales del frontend web. Sin operaciones Git, modificaciones del backend o del móvil, ni publicación.

## Monitorear · Google Maps · 2026-10-28

Se añadió `/monitorear`, con accesos desde Administración y la navegación. Requiere los permisos oficiales de lectura de motoristas, solicitudes y seguimiento. Muestra un marcador por motorista con GPS operativo autorizado y una ficha con carga actual, cupo, solicitudes visibles, artículos, contacto y vehículo. La fecha de captura siempre distingue la última ubicación reportada de una posición confirmada en este instante.

La implementación usa Maps JavaScript API con Advanced Markers y `@vis.gl/react-google-maps` 1.10.1, cargados únicamente al abrir esta sección. No utiliza trazados, Routes, Roads, Geocoding ni Fleet Engine. Los puntos vienen de `/solicitudes/{id}/seguimiento/`; el contrato no permite ubicación libre fuera de solicitudes activas. Se recorren los listados paginados, se agrupan los resultados por motorista y se conserva un solo punto válido, el más reciente. No se inventa un endpoint de GPS general ni se infiere una posición desde evidencias históricas.

La actualización se repite después de 15 segundos, sin ciclos solapados; admite pausa y reintento manual, cancela lecturas al salir u ocultar la pestaña y detiene la repetición ante fallos. Las coordenadas se validan, se comprueba la correspondencia de solicitud/motorista y se retiran puntos que dejan de estar disponibles. La carga total sigue siendo la calculada por Django. Los artículos se consultan solo para la ficha seleccionada.

La clave web se configura en `.env.local` y debe configurarse también en el entorno Production de Vercel antes de una futura publicación. No se imprime ni se copia a archivos de prueba. Se cambió `Referrer-Policy` a `strict-origin-when-cross-origin` para permitir validar la clave restringida por sitio web. Se conserva la atribución del mapa y se enlazan términos y privacidad de Google. Se revisaron las guías y condiciones de Google Maps; no se copiaron fragmentos de sus ejemplos.

Validación: 53 pruebas unitarias y 62 escenarios de navegador de funcionalidad y regresión aprobados, además de compilación y formato. Las pruebas de mapas ejecutan el SDK React con un servicio externo simulado, verificando selección del punto, ficha, errores, retirada de ubicaciones, permisos y adaptación a 320, 375, 820, 1440 y 844 píxeles en horizontal. Capturas identificadas como simulación en `artifacts/monitoreo/`.

El usuario probará el mapa real en Vercel y mantiene la clave restringida a ese sitio; no se hizo una llamada real al mapa desde el origen local ni se comprobó una sesión administrativa real contra la API operativa. Cambios locales, sin publicación, Git, backend ni móvil.

## Almuerzo administrativo · contrato 0.42.0 · 2026-10-29

Se incorporó la entrega completa del contrato adjunto. El directorio de Motoristas envía `en_almuerzo=true/false` junto con los filtros existentes, conserva la empresa y reinicia la página al aplicar un filtro. Muestra una columna con el indicador explícito y la hora `almuerzo_iniciado_en`. Monitorear permite filtrar los registros autorizados ya cargados y representa el mismo indicador en listado y ficha. Una ficha excluida por el filtro deja de mostrarse.

`PAUSED` sigue siendo una pausa genérica: no se deduce almuerzo desde ese estado. Se validan los campos nuevos como booleano y fecha ISO 8601 nullable, manteniéndolos opcionales durante la transición del backend. Su ausencia muestra «Sin información de almuerzo», excluida del filtro «Fuera de almuerzo». Si un servidor anterior devuelve campos ausentes al solicitar el filtro remoto, se indica que no se pudo confirmar su aplicación. La hora mostrada conserva fecha y offset del servidor.

La adaptación es de consulta administrativa: no añade controles ni POST para iniciar o finalizar almuerzos ajenos, ni PATCH de regreso, ni creación de jornadas. Los cierres de las 22:00 y sus guardas corresponden a Django; no se ejecutan reglas de cierre con el reloj del navegador. El contrato informa que el despliegue, la migración externa 0004 y el mantenimiento de 0.42.0 siguen pendientes en Render. Estas tareas permanecen fuera del frontend.

Validación: 59 pruebas unitarias y 18 escenarios de navegador de almuerzos y regresión de administración/monitoreo aprobados; compilación y formato correctos. Se verifican filtros, empresa/paginación, pausa genérica, respuesta anterior al despliegue, actualización del estado y ausencia de escrituras de almuerzo. Capturas de escritorio, tableta y móvil inspeccionadas en `artifacts/almuerzos/`. API y mapas simulados, sin consumos de Google ni cambios en datos operativos.

Cambios locales, sin Git, publicación ni modificaciones de backend, móvil, entornos o credenciales.

## Tubos/frascos y recuperación · contrato 0.43.0–0.44.0 · 2026-10-30

Se incorporó el contrato adjunto completo de 0.44.0. El alta declara tubos y frascos independientes, ambos 0..2147483647 y al menos uno positivo. Se retiran controles y payload de artículos, incluido el manejo de errores por índice. La validación conserva los errores por cantidad y los valores ante HTTP 400/409. No se habilita el alta pendiente de Network.

Los listados y detalles de solicitudes, el directorio de motoristas, los resúmenes y Monitorear muestran frascos por separado. La carga y los cupos se leen de Django sin calcular disponibilidad en el cliente. Los acumulados de reportes no se limitan al máximo de una solicitud. Null histórico y campos nuevos ausentes durante el despliegue muestran «No registrado», sin sustituirlos por cero ni convertir artículos antiguos a recipientes. Los artículos anteriores quedan en una tabla de historia con referencia, condición y notas; desde Monitorear se enlaza a ese detalle.

La configuración EMPRESA/RED incorpora límite de frascos con el mismo alcance y permisos existentes. No se configura desde perfiles individuales. El PATCH de corrección usa `/carga/`, motivo y las cantidades editables: tras la recolección solo permite completar desconocidos y omite los valores conocidos; las terminales no ofrecen modificaciones. Una carga desconocida debe completarse antes de asignar, y disponibles recibe ambos conteos, incluso ceros.

El 503 `CIERRE_OPERATIVO_PENDIENTE` muestra preparación temporal y respeta Retry-After con un plazo monotónico, conservando datos y JWT, también durante renovación. No se repiten escrituras. Durante la espera el cliente bloquea nuevas peticiones y los controles de reintento quedan deshabilitados. En Monitorear este 503 se propaga aunque ocurra al leer GPS, retira los puntos y permite reintentar después; no se confunde con una ubicación ausente.

La entrega nueva confirma que el backend ya aplicó externamente la migración de almuerzo 0004. Las dos migraciones de tubos/frascos siguen pendientes externamente según el documento, junto con publicación coordinada del backend 0.43/0.44 y frontend. No se realizan esas operaciones desde este trabajo.

Las capturas de alta, límites, directorio y resumen están en `artifacts/carga/`, a 320, 820 y 1440 píxeles. Se inspeccionaron teléfono, tableta y escritorio y se comprobó ausencia de desbordamiento del documento. Las pruebas usan API y mapas simulados; Google Maps real y la API de Render no se consultan.

Compilación TypeScript/Vite correcta; aviso no bloqueante de Vite por chunk principal de 501.70 kB (145.41 kB gzip). Cambios locales del frontend web, sin publicación, operaciones Git, cambios de backend/móvil ni modificaciones de entorno o credenciales.

Validación final: **71 pruebas unitarias y 53 escenarios distintos de navegador aprobados** en las ejecuciones de administración, alta, carga/503, asignación, límites compartidos y monitoreo. Las dos pruebas nuevas de alta se corrigieron para localizar los controles por rol; los errores de campo se localizan sin exigir que desaparezca su texto del nombre accesible. La revisión del mapa usa los conteos actuales y consulta artículos como historial. No se ejecutó la comprobación opcional de Google Maps real. Compilación y formato correctos.

## Acceso visible a Almuerzos · 2026-10-30

Los indicadores existentes en Motoristas y Monitorear se conservan. Se añade una sección dedicada `/almuerzos`, cargada al abrirla, con enlace «Almuerzos» en la navegación principal y «Revisar almuerzos» en Administración. Este último abre directamente el filtro de motoristas en almuerzo.

Las tarjetas muestran nombre, correo, indicador explícito, hora de inicio con offset, estado operativo y vigencia del perfil. Se consultan los filtros y la paginación del servidor, con actualización manual y datos desconocidos diferenciados. Las pausas genéricas no se convierten en almuerzos. El administrador revisa el estado actual sin poder iniciar o terminar almuerzos de otros; no se añaden POST/PATCH ni se cambian permisos. Se exige `repartidor.ver` y el acceso administrativo existente, sin necesitar permisos de mapa o reportes.

Capturas de la nueva sección en `artifacts/almuerzos/seccion-{320,820,1440}.png`. Cambios locales del frontend web, sin publicación, Git ni modificaciones del backend o móvil.

Validación de esta sección: **8 escenarios de navegador aprobados**, incluidos accesos de menú/Administración, permisos, filtro remoto, regreso reportado, datos desconocidos y regresión de Motoristas/Monitorear. Capturas de 320, 820 y 1440 píxeles inspeccionadas sin desbordamiento. Compilación y formato correctos; API simulada, sin consultas operativas.

## Empresa fija en Corporate y selector de Network · 2026-10-30

Corporate oculta el campo «ID de empresa» y los controles para cambiar de organización. La empresa se toma del perfil autenticado en almuerzos, motoristas, resúmenes, solicitudes, sucursales, ubicaciones, flota y límites. La consulta de empresas muestra únicamente «Mi empresa». Un ID ajeno en la URL no reemplaza el contexto, y los filtros de Corporate retiran ese parámetro de las URLs que generan.

El selector se conserva para `OPERADOR_RED`, rol administrativo de Network documentado en el contrato. Un alcance GLOBAL de Corporate no se confunde con ese rol. Monitorear añade empresa a directorio y solicitudes, excluye los registros de otras empresas y no consulta sus posiciones. No se modifican los permisos ni el rol del usuario: la autorización definitiva permanece en Django.

Se añadieron comprobaciones de navegador para Corporate, Network, alcance global de Corporate, URLs con empresa ajena, ausencia de consultas a un directorio multiempresa en Corporate y visualización móvil de Almuerzos. Las muestras de solicitudes y motoristas de distintas secciones del contrato se normalizan a la misma empresa únicamente en los fixtures, para representar una sesión Corporate coherente. Los datos de prueba ajenos siguen presentes en los casos que verifican su exclusión.

Cambios locales del frontend, sin Git, publicación ni modificaciones de backend, móvil, entornos o credenciales. La API y Google Maps se simulan en las pruebas.

Validación: **75 pruebas unitarias y 36 escenarios distintos de navegador aprobados** para alcance de empresa, administración, almuerzos, límites y monitoreo. La regresión de cliente Network se comprobó separadamente tras distinguir en su fixture el administrador de cliente y el operador global de la red. Compilación TypeScript/Vite y formato correctos. Se inspeccionó `artifacts/empresa/corporate-almuerzos-320.png`, sin campo de empresa ni desbordamiento.

## Seguimiento administrativo de jornada · contrato 0.45.0 · 2026-10-30

Se incorporó la entrega completa de 0.45.0. Monitorear utiliza exclusivamente `GET /api/v1/seguimiento/motoristas/` para posiciones de jornadas vigentes. Incluye espera, pausa y almuerzo, aun con cero servicios y `es_operativo=false`. No consulta GPS por solicitud ni utiliza ese endpoint anterior como fallback. El nuevo permiso `repartidor.ver_ubicacion` exige alcance de empresa completa o global; una sucursal no habilita la lectura de toda la flota. Network requiere GLOBAL y no envía `empresa_id`; Corporate conserva la empresa automática del perfil y excluye registros ajenos.

Se consumen todas las páginas antes de reconciliar marcadores. Un motorista ausente del ciclo completo se retira del mapa, y un error no conserva puntos como conectados. Los decimales se validan y convierten sin reemplazar null por 0/0; se verifican fechas de captura respecto de la jornada y la hora del servidor y la coherencia de ubicación/vigencia. Los cinco estados del GPS se muestran como ausencia, calidad desconocida, baja precisión, antigua o reciente. La antigüedad parte de la devuelta por el servidor y avanza con tiempo monotónico; el reloj civil del equipo no determina la frescura. Se utilizan los umbrales y el intervalo devueltos, sin fijar 120 segundos/50 metros/15 segundos en el cliente.

La ficha muestra nombre, estado, almuerzo, servicios, precisión, antigüedad y jornada. Los instantes de inicio/cierre conservan el offset del servidor. Carga, vehículo y contacto se amplían únicamente al seleccionar y con `repartidor.ver`; las solicitudes con `solicitud.ver`. Se comprueban usuario, motorista, empresa y asignación antes de mostrar información adicional. Una cuenta con solo permiso de ubicación puede usar el mapa sin acceso a todos los pedidos. Se mantienen pausa, abortos, reintento de errores y manejo del 503 temporal existente.

Validación: **80 pruebas unitarias y 26 escenarios distintos de navegador aprobados** de monitoreo, seguimiento de jornada, almuerzos y alcance de empresa. Incluye GPS no operativo sin pedidos y durante almuerzo, permisos mínimos/sucursal/Network global, calidad, reloj local desalineado, intervalo configurable, paginación parcial, retirada al cierre, 403/404 sin fallback, 503, selección de puntos y diseño a 320/375/820/1440/horizontal. Las comprobaciones finales de permisos y capturas se repitieron tras el ajuste de presentación. Compilación y formato correctos. Capturas actuales en `artifacts/monitoreo/`, inspeccionadas en teléfono y escritorio.

Se consultaron las skills actuales de Google Maps React, Advanced Markers y compliance-review. La integración conserva Maps JavaScript API, SDK `@vis.gl/react-google-maps` 1.10.1, Advanced Markers, clave web restringida, Map ID y atribución. No se copiaron fragmentos de Google ni se agregaron productos de rutas. Las pruebas usan API y mapas simulados; no se consumió Google real ni se consultó Render.

La entrega confirma migraciones de 0.44 aplicadas externamente y ruta de carga publicada; 0.45 no necesita migración. El backend 0.45 todavía debe publicarse en Render, y el móvil debe mantener el envío de GPS durante toda la jornada para disponer de capturas recientes sin servicios. Este trabajo solo adapta el frontend y queda local, sin publicación, Git, backend, móvil, variables de entorno o credenciales modificados.

## Evidencias, fechas y HTTP 410 · contrato 0.46.0 · 2026-11-02

Se revisó y completó la adaptación parcial que ya estaba presente al recibir el adjunto. El contrato HTTP coincide con la copia local salvo una nota de integración del encabezado, ahora retirada del contrato y conservada como estado de trabajo únicamente en la documentación del frontend. No se repiten cambios del mapa ni se modifica el móvil.

La vista conserva los campos nuevos de vencimiento y eliminación, diferenciando ausencia de original y retención confirmada. Se elimina la inferencia del motivo basada en Date.now: el reloj del equipo no decide si la fotografía venció. Las fechas se muestran con el offset recibido. HTTP 410 o eliminación informada muestran «Imagen eliminada por retención»; 404 muestra «Imagen no disponible». Se conserva la evidencia histórica y el JWT, se actualiza la fila tras una descarga rechazada y se evita repetirla automáticamente.

El visor descarga un binario con Bearer y libera su object URL al cerrar, cambiar página o salir; no mantiene una imagen seleccionada fuera de los resultados actuales. El cliente admite FormData con el boundary del navegador, sin forzar JSON ni convertir la foto a Base64. No se agrega alta de evidencias del motorista ni gestión del almacenamiento del backend.

Pruebas con API e imágenes ilustrativas, sin Render ni Google real. Cambios locales del frontend web, sin Git, publicación, cambios de backend, móvil, entornos o credenciales. Según el adjunto, las migraciones están aplicadas y la publicación del código 0.46 y la recuperación/verificación de seis originales externos siguen fuera de este trabajo.

Validación final: **84 pruebas unitarias y 15 escenarios de navegador aprobados**, con compilación TypeScript/Vite y formato correctos. Se verifican FormData/Bearer, HTTP 410 sin renovación o pérdida del JWT, fechas opcionales, ausencia de Base64 en DTO, reloj adelantado, 404/410 sin reintentos, 403 diferenciado, liberación de object URLs y regresión administrativa. Capturas de 320/820/1440 píxeles en `artifacts/retencion/`; se inspeccionó escritorio y se comprobó ausencia de desbordamiento en todos los anchos. Se actualizó la muestra visual de retención para que sus fechas de captura, vencimiento y eliminación sean coherentes y se volvió a comprobar ese escenario. Aviso no bloqueante de Vite por tamaño del chunk principal, conservado sin cambiar el límite de compilación.

## Docker del frontend web · 2026-11-02

Se adaptó la guía adjunta al frontend React/Vite: compilación con Node y servicio estático con Nginx sin privilegios. El Dockerfile separa desarrollo, pruebas y producción; las bases se fijan por digest y la instalación usa el lockfile sin scripts de terceros. El contexto excluye entornos, credenciales, dependencias locales y configuración del agente. La imagen final recibe únicamente la compilación y Nginx.

Se añadieron Compose independientes para compilación local, desarrollo con recarga, pruebas aisladas e imagen de producción ya publicada. Producción usa puerto interno 8080, publicación en loopback, archivos de solo lectura, temporales en /tmp, capacidades retiradas y healthcheck HTTP. Las rutas SPA funcionan al abrirlas directamente; assets ausentes y rutas /api/ devuelven 404. Se conservan los encabezados de Vercel y la API sigue siendo Django con JWT directo desde el navegador.

Se construyeron las tres imágenes en Docker Desktop Linux. Nginx arrancó saludable con UID 101 y configuración válida; se verificó la ausencia de Node, fuentes y archivos de entorno en el contenido servido. La comprobación HTTP aprobó rutas, salud, JS/CSS, MIME, caché, encabezados y 404. Aprobaron **84 pruebas unitarias dentro de Docker** y también localmente. Chrome comprobó React, redirección de rutas protegidas, configuración y ausencia de desbordamiento a 375 × 812 tanto en Nginx como en Vite. Los cuatro archivos Compose y el formato se validaron.

La verificación usó la URL pública Corporate y clave de Maps vacía; el navegador bloqueó las solicitudes externas. No se comprobó login real, datos de Render ni Google Maps real. No se modificaron backend, móvil, variables de entorno o credenciales, ni se ejecutaron operaciones Git. Buildx se ejecutó con recopilación de información Git desactivada. No hubo publicación en Vercel ni en registros de imágenes. Los contenedores y redes temporales se retiraron después de verificar; las imágenes locales se conservaron. Instrucciones completas en [deploy/DOCKER.md](./deploy/DOCKER.md).

## Conexión con Corporate local desde Docker · 2026-11-02

Se confirmó el fallo en la frontera navegador/API: Corporate responde en 127.0.0.1:8001, pero el preflight del login no autoriza el origen 127.0.0.1:8080. La salud de Nginx no comprobaba esa conexión. No se modificó CORS ni ningún archivo o contenedor del backend.

Se añadió compose.local.yaml como complemento del Compose base. Compila el cliente con VITE_API_PROXY=true y conserva Corporate local como identidad de sesión. Nginx reenvía exclusivamente /api/v1/ a host.docker.internal:8001, preserva Bearer, cuerpo, parámetros, Date y Retry-After, retira cookies y no reintenta escrituras. Los encabezados que establece el frontend se emiten una sola vez. La conexión directa de Vercel y el modo predeterminado permanecen disponibles; el flag de proxy tiene valor false por defecto en Docker. No se cambiaron archivos .env reales.

El frontend quedó iniciado y saludable en http://127.0.0.1:8080 con el complemento local. Nginx pasó la validación; aprobaron 84 pruebas unitarias y la comprobación HTTP del modo local. Esta última confirma perfil sin JWT con 401 y login vacío con 400 JSON. Chrome verificó el recorrido del formulario real hacia la API del mismo origen y la respuesta de validación de Corporate sin errores de red/CORS; el payload se vació antes de enviarlo y no se usaron credenciales reales. No se afirma haber autenticado una cuenta ni validado sus permisos. Se documentó el arranque y la comprobación en deploy/DOCKER.md. Sin operaciones Git, cambios de backend/móvil ni publicación externa.

## Compose simplificado · 2026-11-03

Se redujeron los cinco archivos Compose a dos: compose.yaml para Corporate local y compose.prod.yaml para ejecutar una imagen publicada en el servidor. El Compose local integra la configuración antes repartida entre el archivo base y compose.local.yaml: API 127.0.0.1:8001, proxy del mismo origen y montaje de Nginx de solo lectura. Se retiraron compose.local.yaml, compose.dev.yaml y compose.test.yaml. Desarrollo y pruebas siguen disponibles con los scripts npm y los targets existentes del Dockerfile; se documentó también la ejecución de pruebas en Linux sin un Compose adicional.

Se actualizaron README.md, deploy/DOCKER.md y el comentario del ejemplo de entorno. Los dos Compose pasan config --quiet. El frontend existente se comprobó con el Compose local único, sin necesidad de reconstruir: continúa saludable en 127.0.0.1:8080, nginx -t correcto y comprobación HTTP local aprobada, incluidos perfil sin JWT (401) y login vacío (400 JSON). No se realizó login con credenciales reales, despliegue de producción, publicación de imágenes, cambios de backend/móvil, modificación de entornos reales ni operaciones Git.

## Reportes Excel/PDF y avisos de desvío · contrato 0.50.0 · 2026-11-03

Se incorporó el adjunto completo 0.50.0, incluidas las notas 0.47–0.49 de Docker/disponibilidad del backend. No se ejecutaron sus scripts, migraciones o cambios de base. Se conservaron los dos Compose del frontend y la conexión local a Corporate8001.

Resúmenes diarios incorpora descarga administrativa en Excel o PDF mediante el endpoint oficial, con fechas, motorista y perfil activo opcionales. Se delega el día por defecto al servidor y no se envía paginación ni se genera el archivo con las filas de la tabla. Corporate conserva su empresa del perfil sin mostrar un selector; el operador global de Network omite empresa_id. La descarga exige los cinco permisos de reporte y alcance administrativo completo. El backend sigue autorizando los resultados.

El cliente usa Bearer y Accept según formato, valida el MIME y conserva el nombre expuesto por Content-Disposition, incluido UTF-8, con saneamiento de rutas y nombre alternativo si falta. Los errores JSON permanecen visibles por campo y no se convierten en archivos ni errores de conexión. Se conserva el comportamiento JWT de renovación de GET y de 503 temporal. El formulario conserva filtros, bloquea concurrencia, cancela al salir y libera object URLs.

Monitorear añade avisos propios del día, paginados y actualizados junto con el monitoreo, al abrir la lista y al recuperar foco/red. Se reemplaza la página, se deduplica por ID y se permite marcar leído mediante el POST oficial, sin reintentos automáticos. Un 404 de aviso vencido provoca lectura nueva para retirarlo. Los enlaces solo apuntan a la solicitud interna correspondiente y requieren permiso para consultarla. DESVIACION_RUTA también se identifica en el historial de solicitudes.

No se infiere desvío activo desde una notificación: ese listado no proporciona finalizada_en. Se presenta «Desvío reportado» con esa aclaración; leer un aviso no afirma que el motorista regresó. No se añaden trazados, cálculo de desvíos en el navegador, llamadas a APIs Google ni consultas de endpoints GPS/mi-ruta del motorista. La comparación histórica de kilómetros con Google continúa pendiente según el contrato.

Validación: **93 pruebas unitarias y 47 escenarios distintos de navegador aprobados** entre reportes, avisos, monitoreo, resúmenes, alcance de empresa, jornada y retención de evidencias. Se corrigieron selectores de estado ambiguos al añadir el contador de avisos y el fixture de descarga expone Content-Disposition como exige el contrato. Se verificaron bytes/nombres de Excel/PDF, filtros, permisos, JSON 400/403, cancelación y liberación de object URLs, aviso vencido, enlaces seguros y ausencia de desbordamiento a 320/820/1440 píxeles. Capturas en artifacts/reportes/, inspeccionadas en móvil y escritorio; la captura final de avisos espera que termine de cargar el mapa simulado. La comprobación opcional de Maps real no se ejecutó. API y archivos ilustrativos, sin exportar datos operativos ni autenticar cuentas reales.

Compilación TypeScript/Vite y formato correctos; se conserva el aviso no bloqueante del chunk principal de aproximadamente 512 kB. Se reconstruyó solo el frontend Docker local y quedó saludable en http://127.0.0.1:8080. La comprobación HTTP local aprobó Nginx/SPA/assets/encabezados y las respuestas 401/400 sin credenciales. Sin operaciones Git, cambios de backend/móvil, modificaciones de entornos reales o publicación externa. Render requiere publicar el backend 0.50 y verificar allí las nuevas funciones por separado.

## Primera auditoría con skills de calidad y rendimiento · 2026-11-03

Se aplicaron web-quality-audit, performance, accessibility y best-practices, además de las guías de React y el sistema visual existente. La auditoría se realizó contra el frontend Docker local, con API ilustrativa interceptada para las pantallas autenticadas. El informe completo, condiciones y pendientes están en [deploy/AUDITORIA_WEB.md](./deploy/AUDITORIA_WEB.md).

Lighthouse 13.6.0 registró tres cargas frías móviles antes y tres después, con Chrome 156, 375 × 812, CPU ×4 y red simulada de aproximadamente 1,6 Mbit/s. Medianas: transferencia total del login de 1,80 MB a 207 kB (88,5 % menos), LCP de 1,89 s a 1,54 s, CLS de 0,0179 a 0 y rendimiento de 93 a 95. Accesibilidad y buenas prácticas del login se mantuvieron en 100. Son resultados locales de laboratorio; no son datos CrUX/RUM ni una prueba de mejora de INP real.

Se creó una copia WebP de la marca a 192 × 192 (8814 bytes) a partir del PNG original de 1 186 868 bytes, conservando este último. Vite genera su URL con hash. Las pantallas administrativas pasan a React.lazy con Suspense y límite de errores recuperable; no se difieren los permisos o la validación JWT. El JavaScript inicial descomprimido queda en aproximadamente 395 kB y desaparece el aviso de chunk >500 kB. Se movió la carga de fuentes a HTML con preconexiones y se activó gzip solo para assets JS/CSS de Nginx, validando Vary y el contenido.

Axe 4.14.0 detectó contraste insuficiente en el pie y el contexto de Resúmenes. Ambos usan ahora el color secundario del sistema visual. Login y el formulario de reportes solo enlazan descripciones de error existentes y exponen aria-invalid cuando corresponde. Administración y Resúmenes se verificaron a 375 y 1440 px, incluyendo un 400: sin violaciones automáticas tras las correcciones. Los nodos recortados de tablas con scroll conservan revisión manual pendiente de contraste; no se declara conformidad WCAG completa. Escape cierra el menú y restaura el foco.

Compilación, 93 pruebas unitarias y 10 escenarios distintos de navegador aprobados. Entre ellos hay recorridos de 17 pantallas a 375 y 1440 px, navegación táctil/teclado, descarga y cancelación de reportes, filtros/errores y recuperación ante fallo de carga de un módulo. npm audit --omit=dev informó cero vulnerabilidades conocidas en dependencias de producción. El frontend Docker quedó reconstruido y saludable; su comprobación HTTP valida compresión, SPA/assets/encabezados y conexión sin credenciales a Corporate mediante 401/400.

Las herramientas Lighthouse y axe se instalaron temporalmente fuera del proyecto, sin nuevos paquetes de producción o cambios del lockfile. No se publicaron cambios en Vercel, no se ejecutaron operaciones Git y no se tocaron backend, móvil, archivos .env reales ni credenciales. Los documentos PDF/Excel del backend no se rediseñaron. Pendientes: evaluar fuentes alojadas localmente, revisar JS común adicional y medir rutas/INP con usuarios o una cuenta de prueba autorizada. Las evidencias de laboratorio y capturas están en artifacts/auditoria/.

## Cobertura administrativa por departamento · contrato 0.51.0 · 2026-11-03

Motoristas incorpora el departamento fijo de operación, la identificación de perfiles pendientes y filtros de país/departamento/cobertura. La configuración administrativa usa el endpoint dedicado y exige motivo. Corporate obtiene el país de su empresa; Network global lo introduce explícitamente. Las sugerencias proceden del backend y permiten entrada manual. La cobertura no sustituye a la disponibilidad calculada por Django.

La edición se bloquea si hay servicios activos; un rechazo posterior del servidor conserva los campos para revisarlos. Una respuesta con otro motorista o empresa se considera incumplimiento de contrato. La creación permite preparar un perfil sin cobertura con aviso visible o configurarla desde el alta. Se adaptaron los selectores de usuario y motocicleta a la flota global de Network, conservando el aislamiento de Corporate.

Asignar y reasignar consultan candidatos mediante solicitud_id, sin cantidades manuales ni filtro de empresa que excluya la flota Network. La selección exige cobertura informada y disponibilidad; no determina territorio mediante GPS ni reordena candidatos. No se amplían las consultas ante 403/404 o ausencia de candidatos. Monitorear muestra el departamento desde el detalle completo del motorista, sin cambiar el mapa o el seguimiento.

Se aplicaron las comprobaciones de React y del sistema visual existente. Los campos nuevos tienen IDs separados de los filtros y enlaces de error accesibles. Compilación TypeScript/Vite y formato correctos; 98 pruebas unitarias aprobadas. La carga inicial conserva aproximadamente 395 kB de JavaScript descomprimido, sin aviso de chunk mayor de 500 kB. Capturas del formulario a 320/820/1440 px en artifacts/cobertura/, sin desbordamiento de página ni IDs duplicados; se inspeccionaron visualmente móvil y escritorio.

Aprobaron 43 escenarios distintos de navegador: 18 de cobertura, 10 de gestión, 8 de almuerzos y 7 de monitoreo. Comprueban filtros remotos, payloads Corporate/Network, alcance de sucursal, alta pendiente/configurada, bloqueo por servicios activos, errores 400/403, identidad incorrecta de respuesta, compatibilidad de lectura con DTO anteriores y candidatos vacíos/403/404 sin alternativa global. Se conserva el recorrido de asignar/corregir/cancelar y los módulos de almuerzo y seguimiento con datos simulados.

El frontend Docker local quedó reconstruido y saludable en http://127.0.0.1:8080. La comprobación HTTP aprobó salud, SPA/assets, caché/compresión, encabezados y conexión Corporate sin credenciales mediante perfil 401 y login vacío 400. Las pruebas funcionales emplean API y Maps simulados; no verifican que el backend operativo ya tenga la migración o los endpoints nuevos. El contrato local coincide con el adjunto salvo terminadores de línea. Sin operaciones Git, cambios de backend/móvil, archivos de entorno reales, datos operativos o publicación externa.

## Reportes legibles y alternativa PDF · contrato 0.52.0 · 2026-11-04

Se incorporó íntegramente el adjunto 0.52.0. Las mejoras de altura/columnas Excel, títulos repetidos y fuentes Unicode PDF son responsabilidad del generador del backend. No se modificaron esos documentos ni se añadieron dependencias para regenerarlos en el navegador. Los bytes y nombres descargados se conservan.

El error 400 de formato ya era visible y el selector permitía elegir PDF con los mismos filtros. Se completó su asociación accesible: nombre estable «Formato», descripción del error existente y aria-invalid. Las pruebas detectaron que incluir el mensaje dentro del label cambiaba su nombre accesible; aria-labelledby lo mantiene estable sin ocultar la descripción. El enlace del resumen enfoca el selector, que puede operarse por teclado.

Compilación TypeScript/Vite, formato, 98 pruebas unitarias y 9 escenarios de descarga aprobados. Los dos casos nuevos usan exactamente los mensajes de altura máxima y 32767 caracteres del contrato: no descargan el JSON ni reintentan, conservan fechas/motorista/estado/empresa y permiten elegir PDF explícitamente, comprobando Bearer, bytes y nombre. Se conserva el control de permisos, MIME, cancelación y ancho a 320/820/1440 px.

La skill accessibility guio la comprobación puntual del formulario con error. Axe 4.14.0 no encontró violaciones ni comprobaciones incompletas en ese formulario a 320 y 1440 px; no representa una auditoría WCAG completa del sitio. Árboles de accesibilidad, resultados y capturas en artifacts/reportes-052/. Se inspeccionó la captura móvil del mensaje completo.

Frontend Docker reconstruido y saludable en http://127.0.0.1:8080; comprobación HTTP local aprobada para salud, SPA/assets, caché/compresión, encabezados y respuestas Corporate 401/400 sin credenciales. Las pruebas de descarga usan API y archivos ilustrativos; la maquetación real y las fuentes del generador no se validaron aquí. Render requiere publicar el backend 0.52 para servir los archivos mejorados. Sin operaciones Git, cambios de backend/móvil, entornos reales, credenciales o publicación externa.

## Optimización interna del backend · contrato 0.53.0 · 2026-11-04

Se comparó el adjunto completo con 0.52. La única diferencia contractual es la documentación de optimizaciones internas en permisos, consultas y generación de Excel/PDF. El propio contrato indica que el frontend no debe cambiar modelos, filtros o llamadas. Se actualizan la copia oficial y las referencias de versión, sin modificar React, la API cliente, Docker o dependencias.

Aprobaron como regresión la compilación, las 98 pruebas unitarias y los nueve escenarios de descarga existentes. Estos cubren Excel/PDF, errores de formato, conservación de filtros, permisos Corporate/Network, MIME, Bearer, cancelación, object URLs y diseño responsive. No se realizan benchmarks del backend desde la web ni se atribuyen al navegador las cifras publicadas por 0.53.

No se reconstruye la imagen Docker porque el código servido al navegador y su configuración no cambiaron. Render debe publicar el backend 0.53 para aplicar las mejoras de rendimiento. Sin operaciones Git, cambios de backend/móvil, credenciales, datos operativos o publicación externa.

## Consultas optimizadas y captura GPS cercana · contrato 0.54.0–0.55.0 · 2026-11-04

El adjunto incorpora dos versiones. 0.54 reduce consultas del backend sin modificar endpoints, JSON, permisos o reglas; no exige cambios del frontend. 0.55 publica la política de captura cercana en endpoints del motorista y requiere implementación en Flutter para cambiar frecuencia, procesar `llegadas_detectadas` y abrir evidencia. El frontend administrativo no usa esos endpoints ni controla el GPS del dispositivo.

Se actualizan la copia contractual y las referencias de versión. No se modifica React, API cliente, mapas, Docker o dependencias. Monitorear conserva su función administrativa: presenta posiciones recibidas y datos de motorista sin calcular llegada o elegir una parada.

Aprobaron como regresión la compilación, 98 pruebas unitarias y 20 escenarios de navegador: seis de evidencias, siete de monitoreo y siete de sesión. La verificación recorre interfaz, API simulada, respuesta y representación; incluye JWT/CORS, renovación y cierre, posiciones, permisos, 503, Google Maps fallido, retención 404/410 y liberación de imágenes privadas. No prueba el comportamiento Android ni afirma integrada la frecuencia cercana. Render necesita el backend 0.55 y el proyecto Flutter requiere su implementación propia.

Sin operaciones Git, cambios de backend/móvil, credenciales, datos operativos o publicación externa.

## Reportes periódicos y servicios diarios · contrato 0.57.0 · 2026-11-04

El reporte administrativo se divide en dos bloques claramente diferenciados. «Resumen de motoristas» permite elegir mensual o quincenal, mes/año y la quincena solo cuando corresponde. «Servicios diarios asignados» exige una fecha independiente. Ambos conservan formato Excel/PDF, motorista opcional y filtro de perfiles activos; cada uno mantiene su propio estado de carga, error y descarga.

El cliente llama únicamente a `/reportes/motoristas/descargar/` o `/reportes/servicios/descargar/` según el bloque. El resumen mensual omite `quincena`; ninguno envía los rangos retirados ni paginación. Corporate incorpora su empresa desde el perfil sin mostrar el ID, mientras Network global omite ese filtro. Los errores 400 se enlazan con su control, un error físico de Excel permite seleccionar PDF sin perder filtros y una respuesta con MIME incorrecto no se guarda como archivo.

La presentación conserva el sistema visual existente, con jerarquía propia para cada bloque, cuadrícula flexible y acciones apiladas a 680 px o menos. Se comprobó que ambos formularios caben a 320, 820 y 1440 px sin desbordamiento ni IDs duplicados. La skill frontend-design orientó esta separación visual y la revisión react-best-practices mantuvo componentes estables, estados locales independientes y limpieza de AbortController/object URLs.

Validación final: compilación de producción aprobada, **99 pruebas unitarias** aprobadas y **9 escenarios de navegador** del módulo aprobados. No se ejecutaron Git, despliegues, Docker, cambios de backend/móvil ni llamadas a servicios reales.

### Separación de Resumen diario y Reportes

`/resumenes` queda dedicada exclusivamente a la consulta diaria en pantalla. Las descargas se trasladan a `/reportes`, con acceso propio en la navegación y carga diferida en un fragmento independiente. El enlace solo aparece con los cinco permisos y el alcance completo requerido; la ruta también vuelve a validar ese alcance para evitar una pantalla vacía o solicitudes no autorizadas.

Los botones de descarga de la web usan ahora el rojo corporativo `#d1393d`, con estado hover rojo oscuro. Los colores internos de los archivos Excel/PDF son generados por Django y no pueden modificarse desde este frontend sin cambiar el backend.

## Rendimiento GPS y preparación de imágenes · contrato 0.56.0 · 2026-11-04

El contrato 0.56 optimiza el procesamiento interno de Django cuando el GPS dispara reintentos de asignación y cuando el backend prepara fotografías Base64. No cambia endpoints, JSON, permisos, fechas, estados o archivos descargados. Por ello se actualizan la copia contractual y las referencias de versión sin modificar React, API cliente, mapas, Docker o dependencias.

Aprobaron como regresión la compilación, 98 pruebas unitarias y 13 escenarios de navegador: seis de retención de evidencias y siete de monitoreo. La verificación recorrió interfaz, API simulada, respuesta y representación, incluidos permisos, 404/410, liberación de object URLs, posiciones, 503, fallo de Google Maps y diseño responsive. La web no convierte fotos, no envía GPS y no reproduce la concurrencia o los benchmarks de Django/PostgreSQL.

No se reconstruye Docker porque el código servido al navegador no cambia. Render debe publicar el backend 0.56 para aplicar la optimización. La captura cercana de 0.55 sigue requiriendo implementación en Flutter. Sin operaciones Git, cambios de backend/móvil, credenciales, datos operativos o publicación externa.
