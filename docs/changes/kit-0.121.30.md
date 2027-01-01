# Kit 0.121.30: the text check sees every doubled full stop after a time (REQ-156)

- `bin/check-text.sh`: it also refuses a time before a full stop that is followed by more words in braces, a list of times joined before a full stop, and a full stop added with `concat('.')`. TokenRocket had one of these in its app, Boook four, Ajar one: all fixed.
- A brand's steps: take the tag. No migration.
