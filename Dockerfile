# Used by the host (Railway) to build and run the app
# The full image has the tools to compile the database driver if no ready-made one is found
FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
# The database and uploaded photos. Attach a volume here or they are lost on every new version.
ENV DATA_DIR=/data
# The hosted site is always HTTPS
ENV SECURE_COOKIES=1
COPY --from=build /app ./
CMD ["npm", "start"]
