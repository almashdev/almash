# Kit 0.112.2: a business's photos all show, also right after a release (REQ-140)

- Found on boook.ca right after a release: a business page showed one of three photos, another 15 of 26. Asked again for the same photos at another size a few minutes later, most came. The business's website turns away a reader that asks for many files at once, and one refusal hid the photo for ten minutes.
- `photoCache` now asks one website for one picture at a time, and asks up to three times when the answer can change (busy, refused, too slow). Only a picture that is gone (404, 410, not a picture) is left alone for ten minutes; the others for 30 seconds. Two pictures in a row refused at every try: that website is left alone for 30 seconds.
- A brand takes the tag and gives `dir` a folder that stays after a release: `/data/copies/site-photos` on the server (kept, and not in the nightly backup). A temporary folder is emptied by every release.
