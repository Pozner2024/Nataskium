FROM node:26.5.1-trixie-slim@sha256:deae974a69e140f44f434ab29cb519fb5f8fe250fd364b8ca446bd0761acdc6a AS source
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/web/package.json apps/web/
COPY --chown=node:node packages/shared/package.json packages/shared/

FROM source AS api-dependencies
RUN npm ci --omit=dev --ignore-scripts --workspace apps/api --workspace packages/shared
COPY --chown=node:node scripts/api-runtime.mts scripts/
RUN node scripts/api-runtime.mts

FROM source AS build
ENV NUXT_TELEMETRY_DISABLED=1
COPY --chown=node:node apps/ apps/
COPY --chown=node:node packages/ packages/
COPY --chown=node:node eslint.config.mjs ./
RUN npm ci
COPY --chown=node:node scripts/ scripts/

FROM build AS migrate
CMD ["sh", "-ec", "npm run db:deploy -w apps/api && node scripts/grant-runtime.mjs"]

FROM build AS api-build
RUN npm run build:api && node --check apps/api/dist/index.mjs

FROM node:26.5.1-trixie-slim@sha256:deae974a69e140f44f434ab29cb519fb5f8fe250fd364b8ca446bd0761acdc6a AS api
WORKDIR /app
USER node
ENV NODE_ENV=production
COPY --from=api-dependencies /app/runtime/ ./
COPY --from=api-build /app/apps/api/dist apps/api/dist
RUN node --input-type=module -e "import 'sharp'; import '@node-rs/argon2'; import '@prisma/client/runtime/client'; import '@prisma/adapter-pg'; import '@aws-sdk/client-s3'; import '@smithy/node-http-handler'; import 'hono'; import '@hono/node-server'; import 'jose'; import 'pg'; import 'zod'" \
    && test -z "$(find . -type d \( -name effect -o -name tar -o -name esbuild -o -name prisma \) -path '*/node_modules/*' -print -quit)"
CMD ["node", "apps/api/dist/index.mjs"]

FROM build AS web-build
RUN npm run build -w apps/web && node scripts/nuxt-csp.mjs > /app/nuxt-hashes

FROM node:26.5.1-trixie-slim@sha256:deae974a69e140f44f434ab29cb519fb5f8fe250fd364b8ca446bd0761acdc6a AS web
WORKDIR /app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=web-build /app/apps/web/.output .output
COPY --from=web-build /app/nuxt-hashes .
RUN test -z "$(find .output -type d \( -name effect -o -name tar -o -name esbuild \) -path '*/node_modules/*' -print -quit)"
CMD ["node", ".output/server/index.mjs"]

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS proxy
COPY --from=web /app/nuxt-hashes /etc/caddy/nuxt-hashes
COPY deploy/Caddyfile /etc/caddy/Caddyfile
CMD ["sh", "-ec", "CSP_SCRIPT_HASHES=$(cat /etc/caddy/nuxt-hashes); test -n \"$CSP_SCRIPT_HASHES\"; export CSP_SCRIPT_HASHES; exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile"]
