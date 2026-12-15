# ---------- Stage 1: Build React storefront ----------
FROM node:22-alpine AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---------- Stage 2: Production API + static SPA host ----------
FROM node:22-alpine AS runtime
WORKDIR /app/server
ENV NODE_ENV=production \
    PORT=5000 \
    SERVE_CLIENT=true

COPY server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server/src ./src
COPY --from=client-build /app/client/dist /app/client/dist
RUN mkdir -p /app/server/uploads && chown -R node:node /app

USER node
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
