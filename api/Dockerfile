FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5001

COPY package.json package-lock.json ./

RUN npm ci --omit=dev --no-audit --no-fund \
    && npm cache clean --force

COPY src ./src
COPY migrations ./migrations
COPY database.json* ./

EXPOSE 5001

CMD ["sh", "-c", "npx db-migrate up && exec node src/index.js"]