# Full platform: web app + API in one container.  docker build -t tawaqqa .
FROM node:22-slim AS app
WORKDIR /src/app
COPY app/package*.json ./
RUN npm ci
COPY app/ ./
RUN npm run build

FROM node:22-slim AS server
WORKDIR /src/server
COPY server/package*.json ./
RUN npm ci
COPY server/tsconfig.json ./
COPY server/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /srv/server
ENV NODE_ENV=production PORT=8787 APP_DIST=/srv/app/dist
COPY --from=server /src/server/node_modules ./node_modules
COPY --from=server /src/server/dist ./dist
COPY server/package.json ./
COPY --from=app /src/app/dist /srv/app/dist
RUN mkdir -p data && chown node:node data
USER node
EXPOSE 8787
CMD ["node", "dist/index.js"]
