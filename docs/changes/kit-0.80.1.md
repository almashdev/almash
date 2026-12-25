# Kit 0.80.1: a phone app asks once more while the site starts again (REQ-120)

Seen in Boook's app: one 502 during a release left "could not load" on the home until a person pressed Try again.

`createClient` in `native-app/api-core`: a read that gets 502, 503 or 504 with no answer of ours asks once more after 1.5 seconds. A write never does, and an answer the site itself gave is final.

Every brand whose app uses `createClient`: take the tag with the next app build. No other step. Boook reads the same way in its own `net.ts` (PR 145) and can remove its copy when it takes the tag.
