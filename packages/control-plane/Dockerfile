# Build context: repository root
# docker build -f packages/control-plane/Dockerfile .

# Spark + JRE come from the official image (cached as a layer, no 600MB download)
ARG SPARK_IMAGE=apache/spark:4.0.0
FROM ${SPARK_IMAGE} AS spark

FROM node:22-slim AS build

WORKDIR /build

# Root workspace config + all package.json files
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/control-plane/package.json ./packages/control-plane/
COPY packages/console/package.json ./packages/console/

RUN npm install --workspaces --ignore-scripts

# Shared package (must build first)
COPY packages/shared/tsconfig.json ./packages/shared/
COPY packages/shared/src ./packages/shared/src
RUN cd packages/shared && npx tsc

# Brand metadata (imported by control-plane at build time)
COPY brand/sites.json ./brand/

# Control plane
COPY packages/control-plane/tsconfig.json ./packages/control-plane/
COPY packages/control-plane/src ./packages/control-plane/src
RUN cd packages/control-plane && npx tsc

# Console
COPY packages/console/tsconfig.json packages/console/vite.config.ts packages/console/index.html ./packages/console/
COPY packages/console/src ./packages/console/src
RUN cd packages/console && npx vite build

FROM node:22-slim

# Install JRE 17 (Spark 4.0 needs 17 or 21), procps (jps), tini (PID 1)
RUN apt-get update && \
    apt-get install -y --no-install-recommends openjdk-17-jre-headless procps tini && \
    rm -rf /var/lib/apt/lists/*

ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
ENV PATH="${JAVA_HOME}/bin:${PATH}"

# Copy Spark from official image — no tarball download needed
COPY --from=spark /opt/spark /opt/spark
ENV SPARK_HOME=/opt/spark
ENV PATH="${SPARK_HOME}/bin:${PATH}"

# Build tools for better-sqlite3 native addon
RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 make g++ && \
    rm -rf /var/lib/apt/lists/*

RUN groupadd -r tuyere && useradd -r -g tuyere tuyere

WORKDIR /app

COPY --from=build /build/packages/control-plane/package.json ./
COPY --from=build /build/packages/shared/dist ./node_modules/@tuyere/shared/dist
COPY --from=build /build/packages/shared/package.json ./node_modules/@tuyere/shared/package.json
RUN npm install --omit=dev && rm -rf /root/.npm

COPY --from=build /build/packages/control-plane/dist ./dist
COPY --from=build /build/brand/sites.json /brand/sites.json
COPY --from=build /build/packages/control-plane/src/db/schema.sql ./dist/db/schema.sql
COPY --from=build /build/packages/console/dist ./console-dist

ENV NODE_ENV=production
ENV TUYERE_PORT=8420
ENV TUYERE_HOST=0.0.0.0
ENV TUYERE_DB_PATH=/data/tuyere.db
ENV TUYERE_SPARK_SUBMIT_PATH=/opt/spark/bin/spark-submit

RUN mkdir -p /data && chown tuyere:tuyere /data
VOLUME ["/data"]

USER tuyere
EXPOSE 8420

ENTRYPOINT ["tini", "--"]
CMD ["node", "dist/server.js"]
