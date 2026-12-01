# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY .npmrc ./

RUN --mount=type=secret,id=GH_TOKEN,env=GH_TOKEN npm ci

COPY . .

RUN npm run build


FROM node:22-alpine AS production

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY .npmrc ./

RUN --mount=type=secret,id=GH_TOKEN,env=GH_TOKEN \
    npm ci --omit=dev && \
    npm cache clean --force

COPY --from=builder /app/dist ./dist

# Resolves the listener port from the same sources the app uses (container env,
# then /app/.env, then 3015) so an override never leaves the probe on a stale
# port.
COPY docker-healthcheck.sh /docker-healthcheck.sh

RUN chmod +x /docker-healthcheck.sh \
    && chown node:node /docker-healthcheck.sh

USER node

EXPOSE 3015

# Liveness: /health is the backend's own readiness endpoint. Probe the
# configured PORT rather than a hard-coded one so an overridden port (via env or
# a mounted /app/.env) does not report the container unhealthy.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["/docker-healthcheck.sh"]

CMD ["node", "dist/main.js"]