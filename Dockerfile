FROM node:24.22.2-alpine3.23@sha256:9b69af715c7f9d038150b54ccccbaeffa9064bbc93e2904c29591ca097316af1 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

ARG PUBLIC_API_BASE_URL
ENV PUBLIC_API_BASE_URL=$PUBLIC_API_BASE_URL
# Optional: without it the "Zobrazit na webu" links are left out.
ARG PUBLIC_WEB_BASE_URL
ENV PUBLIC_WEB_BASE_URL=$PUBLIC_WEB_BASE_URL

COPY . .
RUN test -n "$PUBLIC_API_BASE_URL" && npm run build

FROM nginx:1.31.2-alpine3.23@sha256:54f2a904c251d5a34adf545a72d32515a15e08418dae0266e23be2e18c66fefa

COPY --from=builder /app/build /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY check-api-upstream.sh /docker-entrypoint.d/05-check-api-upstream.sh

# API_UPSTREAM (required at runtime): address of persefona-api for the proxy of /v1/.
ENV PORT=80 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER="^(PORT|API_UPSTREAM|NGINX_LOCAL_RESOLVERS)$"
EXPOSE 80
