FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/build ./build

FROM base AS api
EXPOSE 3333
CMD ["node", "build/bin/server.js"]

FROM base AS worker
CMD ["node", "build/bin/worker.js"]
