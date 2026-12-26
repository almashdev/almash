# Kit 0.91.2: the app asks before the first recording, and voice never cuts a long text (REQ-112)

- `native-app/Speak`: before the first recording on a phone the app says that the recording goes to an AI service that Cloudflare runs, that it is not kept, and asks (App Store rule 5.1.2(i)). Allow is kept on the phone. Not now records nothing and asks again the next time. Both "Speak instead of typing" and "Fill by voice" ask.
- `joinSpoken` cut the whole box at 4,000 letters when the box had no limit of its own, so words spoken into a long lesson or a long email took the end of the text away. It now adds the words up to the limit of the box, and never takes away what is there. A full box stays as it is.

A brand does nothing but take the version, as long as its speech service is the kit's default (Cloudflare Workers AI).
