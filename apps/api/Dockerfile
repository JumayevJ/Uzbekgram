FROM node:22-bookworm-slim
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
RUN npm ci --include-workspace-root
COPY . .
RUN npm run db:generate --workspace @uzbekgram/api
EXPOSE 4000
CMD ["sh", "-c", "npm run db:deploy --workspace @uzbekgram/api && npm run start:dev --workspace @uzbekgram/api"]
