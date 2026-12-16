FROM node:24-bookworm-slim AS web
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /build/backend
COPY backend/pom.xml ./
COPY backend/src/main/ ./src/main/
# The Maven resources section packages the React build under classpath:/static/.
COPY --from=web /build/frontend/dist/ /build/frontend/dist/
RUN --mount=type=cache,target=/root/.m2 mvn --batch-mode --no-transfer-progress -Dmaven.test.skip=true package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=api /build/backend/target/hoo-ledger.jar ./
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "hoo-ledger.jar"]
