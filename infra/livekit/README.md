# Shared LiveKit (in-site calls for every Almash build)

One self-hosted LiveKit on the Almash server serves the hub and every business build (kit `calls`, reference platform release 50, 5010). Calls stay **off** in every build until its env has `CALLS_PROVIDER=livekit`, `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`; until then pages offer the outside call link.

- `docker-compose.yml`: the `livekit/livekit-server` container on the host network (WebRTC needs UDP 50000 to 60000 and TCP 7881), config from `/opt/almash/env/livekit.yaml` (0600 root, never in git).
- `livekit.yaml.tmpl`: copy to the env folder, fill one key pair per build (`hub`, `boook`, `ajar`, ...) and the webhook address of each build. Rooms carry the build's prefix (`hub-meeting-...`), so builds never meet in a room.
- Caddy: `calls.almash.ca` proxies to 127.0.0.1:7880 (signalling over wss). Cloudflare record **DNS only** (grey cloud): WebRTC media cannot pass Cloudflare's proxy.
- Each build's env: `CALLS_PROVIDER=livekit`, `LIVEKIT_URL=wss://calls.almash.ca`, its own `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` (32+ random characters, `openssl rand -base64 33`).
- Firewall: open UDP 50000-60000 and TCP 7881 on the server.
