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

USER node

EXPOSE 3015

# Liveness: /health is the backend's own readiness endpoint. Probe the
# configured PORT (default 3015) rather than a hard-coded one so an overridden
# port does not report the container unhealthy.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3015}/health" >/dev/null || exit 1

CMD ["node", "dist/main.js"]