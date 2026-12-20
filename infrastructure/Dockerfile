FROM node:26.14.0-bookworm-slim
WORKDIR /app
ADD rolnopol.tar ./
RUN npm ci --ignore-scripts --no-audit --no-fund
CMD ["node", "api/index.js"]
