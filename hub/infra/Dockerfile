# The image of the hub (from infra/docker/app.Dockerfile). Built on GitHub's runner from the check job's
# `next build`; nothing is built on the server. Run from hub/:
#   docker build -f infra/Dockerfile -t almash/hub-web:<commit> --build-arg VERSION=<commit> .
# The build root is the repository (the kit is compiled from source), so the standalone server sits in a hub/ folder.
FROM node:22-bookworm-slim
ARG VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 APP_VERSION=${VERSION}
WORKDIR /app
COPY --chown=node:node .next/standalone ./
COPY --chown=node:node .next/static ./hub/.next/static
# public/ holds the live map (style, worker, outlines), copied there by the build
COPY --chown=node:node public ./hub/public
USER node
EXPOSE 3000
WORKDIR /app/hub
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
