FROM node:22-alpine
WORKDIR /app
COPY package.json *.js ./
COPY faelle ./faelle
COPY sprachen ./sprachen
COPY public ./public
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=4s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "server.js"]
