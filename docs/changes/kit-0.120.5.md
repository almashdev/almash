# Kit 0.120.5: the check for unsent emails reads every patch (REQ-149, REQ-150)

- Kit 0.119.0 fails a build when nothing sends an email. It read a `patch_fn` whose new text stands in dollar quotes, not one in plain quotes (`'... ''game_code'' ...'`), so TokenRocket could not take a newer kit: its prize code email is sent, and the check said it was not. Now both are read, with a test.
- The simulation clears a preview of another portal before each page, so one pressed button no longer decides what the next pages show.
- A brand's steps: take the tag. No migration.
