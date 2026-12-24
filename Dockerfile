FROM node:22-alpine AS build
WORKDIR /app
# better-sqlite3 needs a toolchain only if no prebuilt binary matches
RUN apk add --no-cache python3 make g++
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
RUN mkdir -p /app/data
EXPOSE 4000
# Schema is created automatically on boot; run `node dist/src/db/seed.js` once for demo data.
CMD ["node", "dist/src/server.js"]
