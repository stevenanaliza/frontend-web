# Auditoría del frontend VitaGo del 3 de noviembre de 2026

La primera aplicación de las skills produjo mejoras comprobadas en la carga del login y corrigió problemas de contraste y referencias accesibles. El frontend Docker local quedó actualizado en http://127.0.0.1:8080. No se modificaron backend, móvil, variables de entorno reales ni credenciales; no se ejecutó Git ni se publicó externamente.

## Evidencia y condiciones

Se compararon tres navegaciones frías antes y tres después en el mismo equipo, con Chrome 156, Lighthouse 13.6.0, viewport 375 × 812, escala 1 y simulación móvil de CPU ×4, RTT 150 ms y rendimiento de red de 1638,4 kbit/s. La ruta fue /iniciar-sesion del Nginx local, sin sesión ni llamadas a la API durante esas mediciones. Los recursos originales de fuentes de Google participaron en ambos grupos.

| Señal de laboratorio                  | Antes, mediana | Después, mediana |
| ------------------------------------- | -------------- | ---------------- |
| Transferencia total del login         | 1.80 MB        | 207 kB           |
| LCP                                   | 1.89 s         | 1.54 s           |
| FCP                                   | 1.89 s         | 1.54 s           |
| Speed Index                           | 6.09 s         | 5.39 s           |
| Bloqueo total de carga, TBT           | 10.5 ms        | 1.5 ms           |
| Cambios de distribución, CLS          | 0.0179         | 0.0000           |
| Lighthouse rendimiento                | 93/100         | 95/100           |
| Lighthouse accesibilidad del login    | 100/100        | 100/100          |
| Lighthouse buenas prácticas del login | 100/100        | 100/100          |

La transferencia bajó **88.5 %**. Rango de LCP: 1.841–1.894 s antes y 1.541–1.546 s después. El JSON [comparacion.json](../artifacts/auditoria/comparacion.json) conserva medianas, mínimos, máximos y condiciones. Son medidas sintéticas locales: no prueban una mejora de INP ni del p75 de usuarios reales. No hay datos CrUX/RUM de este entorno privado. Las puntuaciones son diagnósticos, no una certificación de accesibilidad o seguridad.

## Hallazgos corregidos

| Evidencia inicial                                                         | Cambio aplicado                                                                   | Comprobación                                                                            |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| PNG de marca de 1254 × 1254 y 1 186 868 bytes, mostrado a 42–51 px        | Copia WebP de 192 × 192 y 8814 bytes en src/assets; se conserva el PNG original   | Marca inspeccionada visualmente y asset compilado con hash                              |
| JS inicial de aproximadamente 512 kB y 333 KiB estimados sin uso en login | Pantallas administrativas mediante React.lazy y Suspense                          | Entrada descomprimida de aproximadamente 395 kB; compilación sin aviso de chunk >500 kB |
| JS/CSS servidos sin Content-Encoding aun aceptando gzip                   | Compresión gzip y Vary en /assets/ de Nginx                                       | test:docker verifica MIME, contenido, gzip y Vary de los assets grandes                 |
| Cadena HTML → CSS → Google Fonts CSS, sin preconexión                     | Hoja de fuentes declarada en HTML y preconexiones a sus dos orígenes              | Misma tipografía; comparación de carga y trazas antes/después                           |
| Contraste 4,33:1 en pie y 4,27:1 en contexto del resumen                  | Color secundario del sistema visual, más oscuro                                   | Axe dejó de reportar esas violaciones en móvil y escritorio                             |
| Referencias aria-describedby a mensajes todavía inexistentes              | Referencias solo cuando se muestra el error; aria-invalid en los campos afectados | Se retiró el aviso de referencias ARIA de las pantallas examinadas                      |

La carga por demanda tiene un límite de errores que conserva la navegación y ofrece recargar si falla un módulo. Se verificó una descarga bloqueada de pantalla y el regreso a una sección ya cargada. No se modificaron permisos ni el cliente JWT, no se difirieron sus comprobaciones y no se añadieron dependencias de producción.

## Verificación funcional y de accesibilidad

- Compilación TypeScript/Vite y 93 pruebas unitarias aprobadas.
- Diez escenarios de navegador aprobados: navegación/permisos, filtros, detalles, cierre, descargas Excel/PDF y cancelación, errores 400, fallo de descarga de módulo y controles de navegación.
- Los recorridos responsive incluyeron 17 pantallas a 375 y 1440 px, sin desbordamiento del documento; la región de tablas conserva su desplazamiento horizontal.
- Axe 4.14.0 se ejecutó en Administración y Resúmenes, a 375 y 1440 px, incluyendo la respuesta 400 de descarga: cero violaciones automáticas tras los cambios. Los nodos parcialmente recortados o con texto muy corto en tablas siguen indicados para revisión manual de contraste; no se cuentan como conformidad automática.
- Se comprobó que Escape cierra el menú móvil y devuelve el foco a su botón.
- npm audit --omit=dev informó cero vulnerabilidades conocidas en el árbol de producción evaluado. No equivale a una auditoría completa de seguridad.
- Nginx y el contenedor están saludables; la comprobación HTTP valida rutas SPA, assets, compresión, encabezados y 404. La conectividad con Corporate se comprueba sin credenciales mediante perfil 401 y login vacío 400.

Las pantallas autenticadas y los archivos de descarga usaron datos ilustrativos y API interceptada. No se abrió una sesión operativa ni se descargaron datos reales; Maps real no se consumió. Los informes, trazas y capturas están en [artifacts/auditoria](../artifacts/auditoria/). Lighthouse y axe se instalaron temporalmente fuera del proyecto, sin scripts de instalación de terceros ni cambios del lockfile.

## Prioridades siguientes

1. **Fuentes externas:** el Speed Index todavía ronda 5.4 s bajo esta simulación. La traza mantiene Google Fonts en la cadena crítica. Evaluar alojar las mismas fuentes en el frontend, conservando sus licencias y midiendo otra vez, si se busca mejorar esa condición de red.
2. **JavaScript compartido:** Lighthouse estima unos 71 KiB de JS transferido sin uso durante login después de las mejoras. Antes de otra división, comprobar qué validación/interfaz común lo necesita y verificar los flujos afectados.
3. **Experiencia real:** medir rutas autenticadas con una cuenta de prueba autorizada y obtener datos de campo antes de afirmar mejoras de INP o de usuarios de producción. Esta auditoría no mide latencia de login o consultas reales de Django.
4. **Documentos:** los reportes PDF/Excel del contrato los genera Django. Las skills de documentos y theme-factory pueden ayudar a diseñar y revisar muestras, pero modificar el generador pertenece al backend. No se cambiaron esos archivos desde el frontend.

SEO público no se priorizó en este panel administrativo autenticado. Se revisaron la estructura semántica y la navegación; no se añadió contenido para indexar datos administrativos.

## Guías utilizadas

Se aplicaron web-quality-audit, performance, accessibility, best-practices, las guías de React y los criterios de UI/UX del proyecto. El tema y los colores de marca existentes se conservaron.

- [Web Vitals y diferencia entre métricas](https://web.dev/articles/vitals).
- [Interpretación de puntuaciones de Lighthouse](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring).
- [Carga diferida en React](https://react.dev/reference/react/lazy).
- [Carga de fuentes web](https://web.dev/articles/optimize-webfont-loading).
- [Compresión gzip de Nginx](https://nginx.org/en/docs/http/ngx_http_gzip_module.html).
