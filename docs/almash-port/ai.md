# AI on the Almash brands (REQ-086, Dec 7 2026)
Code first. Where a model stays: blog writing (aiAsk), the Boook and BuyBack staff assistant (guide answers, fake without a model), BuyBack photo reads.
Provider: Cloudflare Workers AI on the Workers Paid plan (CarmaCars REQ-836, the same account is fine). Change provider with settings only.
Settings in each brand's server env (GitHub secret AI_API_KEY, variables the rest, sent in the deploy's env.add):
- AI_API_KEY: a Cloudflare API token with Workers AI Read and Edit, or the other provider's key.
- CLOUDFLARE_ACCOUNT_ID: the account id (Workers AI base is built from it). Or AI_API_BASE, e.g. https://api.moonshot.ai/v1 for Kimi.
- AI_TEXT_MODEL, AI_VISION_MODEL: optional; defaults in packages/kit/src/ai/index.ts.
Old LLM_URL and LLM_MODEL still work as a fallback while the local model runs. Once AI_API_KEY is live: `almash down ai` on the server and stop setting LLM_*; the deploy step 2b only sets LLM_URL when the server's `ai.on` marker exists.

## Server
Add the repository secrets AI_API_KEY and CLOUDFLARE_ACCOUNT_ID on almashdev/almash, then run the ai-env workflow: it writes `/opt/almash/state/ai.env` (mode 600) over the deploy-infra gate. Every business deploy copies those into its own env file unless the business sets its own (infra/lib/deploy.sh step 2a). A brand's APP_SECRETS can still override.
