# Pehchaan backend (server/): MongoDB, Gemini and Sarvam live here, not on Vercel.
# Build from the repo root:  docker build -f deploy/backend.Dockerfile -t pehchaan-backend .
# (deploy/docker-compose.yml does this for you.)

# ---- build: bundle server/ + the lib/ code it uses into one file ----
FROM node:22-slim AS build
WORKDIR /app
ENV MONGOMS_DISABLE_POSTINSTALL=1
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY server ./server
COPY lib ./lib
COPY seed ./seed
COPY inspiration/library.json ./inspiration/library.json
RUN npm run build:backend

# ---- run: Node + the packages left out of the bundle (mongoose, @google/genai, zod) ----
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4000 \
    MONGOMS_DISABLE_POSTINSTALL=1
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist/server.mjs ./server.mjs
# The demo shop's photos, read when the demo is seeded or reset.
COPY --from=build /app/seed/photos ./seed/photos
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# react-server: lets the bundled `import "server-only"` guards load outside Next.js.
CMD ["node", "--conditions=react-server", "server.mjs"]
