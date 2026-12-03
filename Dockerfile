# syntax=docker/dockerfile:1
FROM node:22-alpine

LABEL org.opencontainers.image.title="EvalBench"
LABEL org.opencontainers.image.description="Model & Prompt Evaluation Harness by SPManchester Private Limited"
LABEL org.opencontainers.image.vendor="SPManchester Private Limited"
LABEL org.opencontainers.image.authors="Sayed Mudassar Akbar <info@spmanchester.com>"
LABEL org.opencontainers.image.url="https://www.spmanchester.com"
LABEL org.opencontainers.image.licenses="MIT"

WORKDIR /app

# Copy application source (zero runtime npm dependencies)
COPY package.json ./
COPY backend/ ./backend/
COPY web/ ./web/
COPY database/ ./database/

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0
ENV DB_PATH=/app/data/evalbench.sqlite

RUN mkdir -p /app/data

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "backend/src/server.js"]
