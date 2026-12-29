# Flight Tracker: one small image containing the API server and the built web app.
# Plain Dockerfile syntax (no BuildKit-only features), so it also builds with the classic builder used by
# some NAS container managers.

ARG NODE_VERSION=24

# --- Build ---------------------------------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS build
WORKDIR /src

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund

COPY . .
ARG APP_VERSION
ENV APP_VERSION=${APP_VERSION}
RUN npm run build

# --- Runtime -------------------------------------------------------------------------------------
# The server is bundled into a single file, so the runtime needs no node_modules.
FROM node:${NODE_VERSION}-alpine AS runtime

LABEL org.opencontainers.image.title="Flight Tracker" \
      org.opencontainers.image.description="Identify the aircraft flying over you: live, animated, vector-rendered flight map." \
      org.opencontainers.image.source="https://github.com/slilley_inta/flight_tracker"

RUN apk add --no-cache tzdata

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/data

WORKDIR /app
COPY --from=build /src/apps/server/dist/ ./dist/
COPY --from=build /src/apps/web/dist/ ./dist/public/
COPY --from=build /src/apps/server/data/ ./data/

RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

CMD ["node", "--disable-warning=ExperimentalWarning", "--enable-source-maps", "dist/index.js"]
