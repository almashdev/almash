# Almash REQ-102 (CarmaCars REQ-1148): the role agents' runner (agents/) as a container on the Almash server. Built there by
# infra/server/agents.sh from the agents/ files. git is needed to keep the public brand repos (what the agents learn) current.
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY *.mjs *.json run.sh ./
COPY briefs ./briefs
USER node
ENV HOME=/tmp ALMASH_STATE_DIR=/state ALMASH_BRANDS_DIR=/state/brands
ENTRYPOINT ["sh", "run.sh"]
