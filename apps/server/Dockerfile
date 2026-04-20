FROM node:22-alpine

WORKDIR /workspace

ENV PNPM_HOME=/pnpm
ENV PATH=${PNPM_HOME}:${PATH}

RUN corepack enable

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/server/package.json apps/server/package.json

RUN pnpm install --frozen-lockfile --filter @pipeops/server...

COPY apps/server apps/server

RUN pnpm --filter @pipeops/server run prisma:generate
RUN pnpm --filter @pipeops/server run build

EXPOSE 3001

CMD ["sh", "-c", "pnpm --filter @pipeops/server run prisma:migrate && pnpm --filter @pipeops/server run prisma:seed && pnpm --filter @pipeops/server run start"]
