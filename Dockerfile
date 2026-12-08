# syntax=docker/dockerfile:1
# Bases verificadas el 2026-11-02; actualizar los digests de forma explícita.
ARG NODE_IMAGE=node:24-alpine@sha256:8a32c8cf649a49915a66e81e7a609223c708d0adabf288ee3f4077d765542f85
ARG NGINX_IMAGE=nginx/nginx-unprivileged:stable-alpine@sha256:44e74ca483234093081138b6d7b6f561d55557756a2deefc3a5056148defeb99

FROM ${NODE_IMAGE} AS dependencias
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 \
    npm ci --ignore-scripts --no-audit --no-fund

FROM dependencias AS fuentes
COPY --chown=node:node index.html tsconfig.json vite.config.ts vitest.config.ts ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public

FROM fuentes AS desarrollo
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM fuentes AS pruebas
COPY --chown=node:node tests ./tests
COPY --chown=node:node VITAGO_API_FRONTEND.md ./
CMD ["npm", "test"]

FROM fuentes AS compilacion
# VITE_* son configuración pública incorporada al navegador, nunca secretos.
ARG VITE_API_URL=https://vitago-back.interactivecore.app
ARG VITE_API_PROXY="false"
ARG VITE_GOOGLE_MAPS_API_KEY=""
ARG VITE_GOOGLE_MAPS_MAP_ID=""
RUN VITE_API_URL="$VITE_API_URL" \
    VITE_API_PROXY="$VITE_API_PROXY" \
    VITE_GOOGLE_MAPS_API_KEY="$VITE_GOOGLE_MAPS_API_KEY" \
    VITE_GOOGLE_MAPS_MAP_ID="$VITE_GOOGLE_MAPS_MAP_ID" \
    npm run build

FROM ${NGINX_IMAGE} AS produccion
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=compilacion /app/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
STOPSIGNAL SIGQUIT
# Proceso principal directo, sin scripts que modifiquen configuración al iniciar.
ENTRYPOINT []
CMD ["nginx", "-g", "daemon off;"]
