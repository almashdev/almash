# Kit 0.99.11: the first words typed in a box are never lost beside the Speak button (REQ-135)

**Fault, in every kit since 0.99.1.** While a person typed in a staff text box at the very moment the page took in new data (a chat takes a
beat every few seconds), the words could vanish. In the browser test of the Zillions staff chat the whole reply was gone in 5 of 25 runs and
Send stayed grey. The Speak button (`dictation/VoiceEnhancer`) listened to each key to take its own note away, and it did so before the form
had heard the key. React then drew the form with its old words over the new ones.

**Fix.** It listens only while a note stands there, and takes the note away after the key is handled.

Checked in Zillions: the same test 20 times, no reply lost.

**A brand** on 0.99.1 to 0.99.10 takes this version in its next release. Nothing else to do.
