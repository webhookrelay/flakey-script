# flakey-script — zero-dependency Node app, tiny image.
FROM node:20-alpine

WORKDIR /app

# Only package.json + source; there are no third-party dependencies.
COPY package.json ./
COPY server.js ./
COPY producer.js ./

ENV PORT=3000 \
    DATA_DIR=/data

EXPOSE 3000
VOLUME ["/data"]

CMD ["node", "server.js"]
