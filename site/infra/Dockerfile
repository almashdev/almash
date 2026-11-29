# The image of the almash.ca site (from infra/docker/app.Dockerfile). Built on GitHub's runner from the check job's
# `next build`; nothing is built on the server. Run from site/:
#   docker build -f infra/Dockerfile -t almash/almash-web:<commit> --build-arg VERSION=<commit> .
# The build root is the repository (the kit is compiled from source), so the standalone server sits in a site/ folder.
FROM node:22-bookworm-slim
ARG VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 APP_VERSION=${VERSION}
WORKDIR /app
COPY --chown=node:node .next/standalone ./
COPY --chown=node:node .next/static ./site/.next/static
COPY --chown=node:node public ./site/public
USER node
EXPOSE 3000
WORKDIR /app/site
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
