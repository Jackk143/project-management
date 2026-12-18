FROM node:24-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY --from=ui /ui/dist ./dist
ENV NODE_ENV=production SERVE_UI=true
USER node
EXPOSE 5000
CMD ["node", "src/index.js"]
