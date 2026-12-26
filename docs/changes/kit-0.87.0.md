# Kit 0.87.0: the phone app with no signal, by voice, and a tick when it is done (REQ-112)

- **Opened before, opens again.** `native-app/saved-files` sits round the app's fetch. A page on the brand's list is kept on the phone for seven days, sealed (AES-256-GCM, the key in this phone's keychain), and shown when the site cannot be reached or takes over 6 seconds. A line says when it was loaded. The site is asked again every 20 seconds and the page renews itself. A refusal is never hidden behind a copy. A read that gets 502, 503 or 504 is asked once more first.
- **One person's copies are only theirs.** They are found by a one-way hash of the sign-in, removed at sign-out, and an answer that arrives after it is not kept. A page that was refused or removed loses its copy. For a minute after a save, a slow signal waits for the new page. Codes, passwords, card, account and ID values are emptied in every copy.
- **Voice in long forms.** `native-app/Speak`: "Speak instead of typing" under each long box and "Fill by voice" on a form with four or more fields. What was heard is shown first. `dictation/spoken` finds the fields in plain code. The clip is deleted. No button shows until the site says voice is on.
- **A tick when a job is done.** `native-app/Done`, used by every view page and form.
- **Directions.** One web link on the page (`native-app/directions`) opens Apple Maps on an iPhone and Google Maps on Android.

- **Photos, PDFs and recordings go up again.** Expo 58's fetch refuses React Native's way of naming a file in a form, so an app's direct uploads ended in "No connection". `startErrorReports` now makes such a part readable for every form in the app, the brand's own included (`native-app/rn/form-files`). The upload queue was not touched by this fault.

An app that starts none of these looks as before, except for the tick and the directions. How a brand takes it: src/native-app/README.md, last section.

Not proven on a real phone: the microphone and the sealed files. They are typed against the packages and tried with stand-ins in a browser at 375 px.
