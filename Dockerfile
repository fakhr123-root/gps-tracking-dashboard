FROM node:20-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js geo_database.js admin_logs.json ./
COPY public ./public
COPY data ./data

# Ensure non-root UID 1000 (used by Hugging Face Spaces) can write logs & data
RUN chmod -R 777 /app

ENV NODE_ENV=production
ENV PORT=7860

EXPOSE 7860

CMD ["node", "server.js"]
