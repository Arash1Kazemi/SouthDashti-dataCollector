# Multi-stage build producing Next's standalone output (see next.config.ts):
# the final image ships a traced subset of node_modules plus server.js.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --fetch-retries=5

FROM node:22-alpine AS builder
WORKDIR /app
# Native @next/swc is glibc-linked; this shim lets it load on Alpine (musl).
RUN apk add --no-cache libc6-compat
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The /api rewrite target is baked in at build time. Inside docker compose the
# API is reachable as `api` on its container port.
ARG API_INTERNAL_URL=http://api:3000
ENV API_INTERNAL_URL=$API_INTERNAL_URL
ENV NEXT_TELEMETRY_DISABLED=1
# --webpack: pure JS bundler, no host-dependent native binary (see aura-shop-frontend).
RUN npm run build -- --webpack

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
# standalone/ omits public/ and .next/static (Next expects a CDN for those); copy them in.
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
