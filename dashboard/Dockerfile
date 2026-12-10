# The platform dashboard (ADR 0009).
# Build: docker build -t platform-dashboard dashboard
# Run:   docker run -p 8080:8080 -e PLATFORM_DEV_AUTH=1 -e PLATFORM_DB=/data/dashboard.db -v <dir>:/data platform-dashboard

FROM oven/bun:1.3.14 AS build
WORKDIR /app
COPY package.json bun.lock ./
# @number0/iroh is an optional dependency: its native module is for glibc (this image is Debian).
RUN bun install --frozen-lockfile --production

FROM oven/bun:1.3.14
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/node_modules ./node_modules
COPY package.json bun.lock ./
COPY src ./src
COPY status ./status
RUN mkdir -p /data && chown bun:bun /data
USER bun
EXPOSE 8080
CMD ["bun", "src/main.ts"]
