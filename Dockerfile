FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY client/ ./client/
COPY server/ ./server/
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package*.json ./
COPY --from=build /app/client/package.json ./client/
COPY --from=build /app/server/package.json ./server/
RUN npm ci --omit=dev --workspace=server --include-workspace-root=false \
    && npm cache clean --force
COPY --from=build /app/server/dist/ ./server/dist/
COPY --from=build /app/client/dist/ ./client/dist/
USER node
ENV PORT=8080
EXPOSE 8080
# Cloud Run probes the port itself; this keeps `docker run` and other hosts honest too.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3   CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/dist/index.js"]
