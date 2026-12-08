# Build context: repository root
# docker build -f packages/control-plane/Dockerfile .
FROM node:22-alpine AS build

WORKDIR /build

# Control plane
COPY packages/control-plane/package.json packages/control-plane/package-lock.json ./control-plane/
RUN cd control-plane && npm ci --ignore-scripts

COPY packages/control-plane/tsconfig.json ./control-plane/
COPY packages/control-plane/src ./control-plane/src
RUN cd control-plane && npx tsc

# Console
COPY packages/console/package.json packages/console/package-lock.json ./console/
RUN cd console && npm ci

COPY packages/console/tsconfig.json packages/console/vite.config.ts packages/console/index.html ./console/
COPY packages/console/src ./console/src
COPY packages/console/public ./console/public
RUN cd console && npx vite build

FROM node:22-alpine

RUN addgroup -S tuyere && adduser -S tuyere -G tuyere

WORKDIR /app

COPY --from=build /build/control-plane/package.json /build/control-plane/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY --from=build /build/control-plane/dist ./dist
COPY --from=build /build/control-plane/src/db/schema.sql ./dist/db/schema.sql
COPY --from=build /build/console/dist ./console-dist

ENV NODE_ENV=production
ENV TUYERE_PORT=8420
ENV TUYERE_HOST=0.0.0.0
ENV TUYERE_DB_PATH=/data/tuyere.db

RUN mkdir -p /data && chown tuyere:tuyere /data
VOLUME ["/data"]

USER tuyere
EXPOSE 8420

CMD ["node", "dist/server.js"]
