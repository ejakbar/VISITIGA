FROM node:22-bookworm-slim AS base

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates python3 make g++ && rm -rf /var/lib/apt/lists/*
RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma/

RUN pnpm install --no-frozen-lockfile --config.enable-pre-post-scripts=true

COPY . .
RUN npx prisma generate
RUN pnpm run build

RUN mkdir -p /app/uploads/tickets /app/uploads/cms /app/uploads/avatars

ENV NODE_ENV=production
EXPOSE 4000

CMD ["sh", "-c", "npx prisma db push && node prisma/bootstrap-seed.cjs && exec node dist/main"]
