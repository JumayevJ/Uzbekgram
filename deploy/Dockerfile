FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --no-audit --no-fund
COPY apps/api apps/api
COPY apps/web apps/web
# Browser REST and Socket.IO traffic will use the exact same HTTPS origin.
ENV NEXT_PUBLIC_API_URL=""
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run db:generate --workspace @uzbekgram/api && npm run build

FROM caddy:2.10-alpine AS caddy
FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends tini ca-certificates openssl && rm -rf /var/lib/apt/lists/*
COPY --from=caddy /usr/bin/caddy /tmp/caddy-upstream
# Render terminates TLS. Install a fresh executable for the unprivileged port
# so Caddy does not inherit the upstream image's privileged-port file capability.
RUN install -m 0755 /tmp/caddy-upstream /usr/local/bin/caddy && rm /tmp/caddy-upstream
COPY --from=build --chown=node:node /app /app
COPY --chown=node:node deploy/Caddyfile deploy/start.sh /app/deploy/
ENV NODE_ENV=production PORT=10000 NEXT_TELEMETRY_DISABLED=1
USER node
RUN caddy version
EXPOSE 10000
ENTRYPOINT ["/usr/bin/tini","-g","--"]
CMD ["bash","/app/deploy/start.sh"]
