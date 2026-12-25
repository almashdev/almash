# Kit 0.65.2: readable grey words in the chat inbox and the search box (REQ-078)

- `chat/chat.css`, `search/search.css`: the quiet words take a softer shade of the text colour. They used the brand's `--muted`, which is a light background in some brands, so "No chats here." was almost white on white. `--akch-muted` and `--aksr-muted` set another colour.
- `chat/chat.css`: the inbox's filter buttons are pills in every brand.
- `agents/agents.css`: the Agents page has the same small intro as other pages.

A brand adopts it by installing 0.65.2. Its own `.akch { --muted: ... }` rule can go. Rollback: the previous version.
