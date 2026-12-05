FROM node:20-slim

# Install Python 3, pip, ffmpeg, and CA certificates for yt-dlp
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    ffmpeg \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install latest yt-dlp (uses system ffmpeg directly)
RUN pip3 install --no-cache-dir --break-system-packages yt-dlp

WORKDIR /app

# Install Node dependencies and build frontend
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
ENV PYTHON_BIN=python3

EXPOSE 3001

CMD ["node", "server.mjs"]
