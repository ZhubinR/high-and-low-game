FROM node:22-alpine AS base
RUN apk add --no-cache openssl
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
ENV NEXT_OUTPUT_STANDALONE=true
RUN npx next build --webpack

FROM base AS prisma-cli
RUN npm install --prefix /opt/prisma --no-save --no-audit --no-fund prisma@6.19.3

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV DATABASE_URL="file:/app/data/prod.db"

RUN mkdir -p /app/data
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=prisma-cli /opt/prisma /opt/prisma

EXPOSE 3000
CMD ["sh", "-c", "/opt/prisma/node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma && node server.js"]
