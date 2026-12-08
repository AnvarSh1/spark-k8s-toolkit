# Build context: repository root
# docker build -f packages/control-plane/Dockerfile .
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

# Control plane
COPY packages/control-plane/tsconfig.json ./packages/control-plane/
COPY packages/control-plane/src ./packages/control-plane/src
RUN cd packages/control-plane && npx tsc

# Console
COPY packages/console/tsconfig.json packages/console/vite.config.ts packages/console/index.html ./packages/console/
COPY packages/console/src ./packages/console/src
RUN cd packages/console && npx vite build

# Spark distribution
# Spark 4.0 supports Java 17 and 21 (https://spark.apache.org/docs/4.0.0/#downloading).
# Alpine uses musl libc which causes issues with Spark's JVM and native Hadoop libs,
# so we use Debian slim as the runtime base.
ARG SPARK_VERSION=4.0.0
ARG SPARK_CHECKSUM=b5a9e2ea22ac971bad81ab079e510f1ab92732efaf790af4b895174b28d99a65d35543f4300caa073257b6fe42062daafe3eea106d1945806166098606f8d03c
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && \
    curl -fSL "https://archive.apache.org/dist/spark/spark-${SPARK_VERSION}/spark-${SPARK_VERSION}-bin-hadoop3.tgz" \
      -o /tmp/spark.tgz && \
    echo "${SPARK_CHECKSUM}  /tmp/spark.tgz" | sha512sum -c - && \
    tar xzf /tmp/spark.tgz -C /opt && \
    mv /opt/spark-${SPARK_VERSION}-bin-hadoop3 /opt/spark && \
    rm /tmp/spark.tgz && \
    apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*

FROM node:22-slim

# Install JRE 17 (Spark 4.0 supports Java 17 and 21; 17 is the safer LTS choice)
RUN apt-get update && \
    apt-get install -y --no-install-recommends openjdk-17-jre-headless procps tini && \
    rm -rf /var/lib/apt/lists/*

ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
ENV PATH="${JAVA_HOME}/bin:${PATH}"

# Copy Spark from build stage
COPY --from=build /opt/spark /opt/spark
ENV SPARK_HOME=/opt/spark
ENV PATH="${SPARK_HOME}/bin:${PATH}"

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
