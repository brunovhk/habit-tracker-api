# syntax=docker/dockerfile:1

# ---------- Dependencies ----------
FROM node:24-alpine AS deps
WORKDIR /app
# The ERD diagram is a repository asset; the image does not need to render it.
ENV DISABLE_ERD=true
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

# ---------- Build ----------
FROM node:24-alpine AS build
WORKDIR /app
# The ERD diagram is a repository asset; the image does not need to render it.
ENV DISABLE_ERD=true
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build && npm run build:seed

# ---------- Production dependencies ----------
FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci --omit=dev --ignore-scripts

# ---------- Runtime ----------
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
# The demo seed, compiled so it runs in this image: `npm run db:seed:prod`.
COPY --from=build --chown=node:node /app/dist-seed ./dist-seed
COPY --chown=node:node package.json prisma.config.ts ./
COPY --chown=node:node prisma ./prisma

USER node
EXPOSE 3000

# Apply pending migrations, then start the API.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/main"]
