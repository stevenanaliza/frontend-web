# Docker del frontend web de VitaGo

Solo se mantienen dos archivos Compose:

| Archivo             | Uso                                                                                |
| ------------------- | ---------------------------------------------------------------------------------- |
| `compose.yaml`      | Ejecutar el frontend con Corporate local, puerto 8001, mediante el proxy de Nginx. |
| `compose.prod.yaml` | Ejecutar en un servidor una imagen de producción ya construida y publicada.        |

Los dos se utilizan por separado. No hace falta combinar archivos ni iniciar el backend desde este proyecto.

## Arranque local

Requiere Docker Desktop iniciado con contenedores Linux y Corporate disponible en `http://127.0.0.1:8001`. Ejecutar desde `frontend web` en PowerShell:

```powershell
$env:BUILDX_GIT_INFO = 'false'
$env:BUILDX_GIT_LABELS = 'false'
$env:BUILDX_GIT_CHECK_DIRTY = 'false'
docker compose --env-file .env.local up -d --build --wait --wait-timeout 60
```

Las variables `BUILDX_GIT_*` evitan que Buildx recopile información Git. Abrir **http://127.0.0.1:8080**. Compose lee únicamente los valores públicos de Maps desde `.env.local`; ese archivo no se copia a la imagen. Corporate local y el proxy están configurados explícitamente en `compose.yaml`, para que no se combinen accidentalmente una API remota y el proxy local.

```powershell
docker compose ps
docker compose logs --tail 100 web
npm run test:docker -- http://127.0.0.1:8080 --local-api
docker compose down
```

La comprobación HTTP valida Nginx, rutas SPA, assets, MIME, caché, encabezados y 404. Con `--local-api` también consulta el perfil sin JWT (401) y envía un login vacío (400), sin autenticar una cuenta. No sustituye la prueba de acceso con credenciales reales. `down` solo retira el frontend y su red, sin volúmenes de bases de datos.

Para cambiar el puerto del frontend:

```powershell
$env:WEB_PORT = '8081'
docker compose --env-file .env.local up -d --wait
npm run test:docker -- http://127.0.0.1:8081 --local-api
```

## Conexión local y configuración

El navegador envía `/api/v1/` al mismo origen del frontend. Nginx lo reenvía a `host.docker.internal:8001`, con Host `127.0.0.1:8001`, preservando ruta, parámetros, cuerpo, Bearer, Date y Retry-After. Esto permite usar Corporate local sin modificar CORS de Django. No se reintentan escrituras ni se usan cookies de sesión. No se reenvían `/admin/`, `/static/` o rutas ajenas a `/api/v1/`.

`compose.yaml` monta `docker/nginx.corporate-local.conf` de solo lectura. Este modo es para Docker Desktop; no debe desplegarse tal cual en un servidor Linux de producción. No inicia ni modifica contenedores de Django o PostgreSQL.

| Variable                   | Uso                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `VITE_GOOGLE_MAPS_API_KEY` | Clave web pública restringida a Maps JavaScript API y al origen autorizado. Vacía muestra el estado de mapa pendiente. |
| `VITE_GOOGLE_MAPS_MAP_ID`  | Map ID propio; vacío conserva el comportamiento de la aplicación.                                                      |
| `WEB_PORT`                 | Puerto local del frontend; por defecto 8080.                                                                           |

Vite incorpora los valores `VITE_*` durante la compilación. Cambiar Maps requiere reconstruir; cambiar solo `WEB_PORT` no. La clave de Maps debe autorizar el origen donde se abre la web. No introducir contraseñas, JWT o claves privadas en argumentos de compilación. Para validar sin imprimir los valores, utilizar `docker compose --env-file .env.local config --quiet`.

## Producción en servidor

El archivo de servidor solo ejecuta una imagen publicada; no compila ni monta archivos del equipo:

```powershell
$env:VITAGO_WEB_IMAGE = 'registro.ejemplo.com/vitago-web:version-revisada'
docker compose -f compose.prod.yaml up -d --wait --wait-timeout 60
```

La dirección es ilustrativa: debe ser una imagen construida para el dominio y backend definitivos, preferiblemente identificada por digest. El Dockerfile usa por defecto `VITE_API_PROXY=false` y no incluye el proxy local. Para crear esa imagen, el responsable debe compilar el target `produccion` con `VITE_API_URL` apuntando al origen público de Django y con los argumentos públicos de Maps. La imagen local `vitago-web:local` apunta al Corporate de este equipo y no debe publicarse como imagen final del servidor.

El puerto queda en `127.0.0.1:8080` detrás del proxy HTTPS del servidor. El dominio debe estar autorizado en CORS de Django y en los referentes de Maps. Vercel conserva su conexión directa y sus archivos independientes. No se ha publicado ninguna imagen ni realizado el despliegue en un servidor.

## Desarrollo y pruebas

Para trabajar con recarga o ejecutar pruebas no se necesita otro Compose:

```powershell
npm run dev
npm test
```

`npm run dev` utiliza `.env.local`. Si el Corporate local no permite el origen de Vite, iniciar con `$env:VITE_API_PROXY = 'true'` antes del comando. Esto utiliza el proxy de Vite. No confundir el puerto 5173 de desarrollo con el 8080 de Nginx.

Los targets `desarrollo` y `pruebas` siguen disponibles en el Dockerfile. Para ejecutar las pruebas aisladas en Linux, manteniendo las variables `BUILDX_GIT_*` del arranque:

```powershell
docker build --target pruebas -t vitago-web-tests:local .
docker run --rm --cap-drop ALL --security-opt no-new-privileges:true vitago-web-tests:local
```

## Contenido y comprobaciones

Node instala el lockfile y compila como usuario sin privilegios. La imagen final contiene Nginx y los archivos de `dist/`, sin Node, fuentes, tests o archivos de entorno. `.dockerignore` utiliza una lista de inclusiones. Las bases están fijadas por digest; actualizar esos digests explícitamente al renovar las versiones.

Nginx escucha en 8080 como usuario sin privilegios. Ambos Compose conservan sistema de archivos de solo lectura, `/tmp` temporal, capacidades retiradas y `no-new-privileges`. `/healthz` comprueba que Nginx puede servir `index.html`; no confirma la salud de Django. Las rutas React sirven la SPA y los assets ausentes devuelven 404. La imagen de producción sin montaje local devuelve 404 en `/api/`.

Los archivos JS/CSS de al menos 1024 bytes en `/assets/` se sirven con gzip y `Vary: Accept-Encoding` cuando el navegador lo acepta. La compresión se configura únicamente para los recursos estáticos. `test:docker` verifica también esa entrega; los detalles de la comparación están en [Auditoría del frontend](AUDITORIA_WEB.md).

El 2026-11-02 se verificaron construcción, salud, Nginx, rutas y navegador, y aprobaron 84 pruebas unitarias dentro de Docker. La conexión local se comprobó después con respuestas reales 401/400 de Corporate y el formulario en Chrome, sin credenciales reales. La simplificación del 2026-11-03 conserva esa conexión y se valida con los dos Compose y la comprobación HTTP local. No se ha probado login real, permisos de una cuenta ni Maps real.

Referencias: [Docker para React](https://docs.docker.com/guides/reactjs/), [variables de Buildx](https://docs.docker.com/build/building/variables/), [Nginx sin privilegios](https://github.com/nginx/docker-nginx-unprivileged) y [variables de Vite](https://vite.dev/guide/env-and-mode).
