# Kit 0.121.28: an app's own form keeps its "Saved."

REQ-120, REQ-149. Seen in a film of the Ajar app: a lister saved an item, the save worked, and no "Saved." showed. The page moved under the finger.

- Cause: after a save the page is read again. `blockKeys` gave a form its own key only when the kit draws the form. Ajar draws its forms itself (`{ t: 'custom', key: 'form', props: { form } }`), so those had their place on the page as the key. One line more or less above the form threw the form away, with its message and anything typed since.
- Now a custom block that carries a form in `props.form` keeps its own key as well. Test: `src/native-app/block-keys.test.ts`.
- A brand that draws its own forms needs this number and a new app build. No change in the brand's code.
