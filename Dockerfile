FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY client/ ./client/
COPY server/ ./server/
RUN npm run build

FROM node:20-bookworm-slim AS runtime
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
EXPOSE 8080
CMD ["node", "server/dist/index.js"]
