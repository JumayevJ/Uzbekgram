FROM node:22-bookworm-slim
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
RUN npm ci --include-workspace-root
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--workspace", "@uzbekgram/web", "--", "-H", "0.0.0.0"]
