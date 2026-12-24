# The server's address stays out of public logs (REQ-077), and a check of a slow site (REQ-116)

- `ci`, `infra`, `ai-env` and `ses-env` read the address and host key from the repository secrets `SERVER_HOST` and `SERVER_KNOWN_HOSTS`, which GitHub masks. They fell back to variables, which it prints. `deploy-brand` lost the same fallback; every brand already has the secrets.
- New read-only job `app-stats` for every site: containers, memory, processor, which outside services have a key, and 15 minutes of requests as counts.
- `infra/tests/public-logs.test.sh` fails when a workflow reads the address from a variable, and when the job would print a visitor's address, query or full path.
- `docs/handoff/OWNER_STEPS.md` is one current list (REQ-022).
