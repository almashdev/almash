# @almash/kit/dictation (REQ-112, CarmaCars REQ-1190)

Speak instead of typing in any long text box.

- `@almash/kit/dictation/enhancer`: `<VoiceEnhancer endpoint buttonClass />`, mount once in a portal layout. A button shows inside the foot of a focused text area (3 rows or more), so it never covers the button under the box. `data-voice="off"` opts a box out, `data-voice="own"` where the form has its own button.
- `@almash/kit/dictation/hook`: `useDictation(onText, endpoint)` for a form with its own button. The browser's speech recognition is used where it exists, else the clip goes to `endpoint`.
- `@almash/kit/dictation`: `handleVoiceUpload(form, env)` is the whole route body for `POST /api/voice/transcribe`. The brand checks sign-in, same origin and a cap of `VOICE_DAILY_CAP` clips a person a day first, then returns `reply.body` as JSON with `cache-control: private, no-store`. The clip is never stored; card-like numbers are removed from the text.
- Needs `AI_API_KEY` (and `CLOUDFLARE_ACCOUNT_ID` or `AI_API_BASE`); `AI_STT_MODEL` is optional. Styles come from `@almash/kit/bug-report/bug-report.css` (`.br-mic`).
