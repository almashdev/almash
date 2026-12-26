# A second copy of every backup, on the company's Google Drive (REQ-139)

- New: `almash backup drive` (`infra/lib/drive.sh`), the timer `almash-drive-backup.timer` (09:00 UTC), the workflow `backup-drive` (connect, run, status) and the job `second-copy` in `restore-test`. How it works and how to connect it: `docs/runbooks/second-backup-copy.md`.
- Ported from the reference platform. Different here: it covers every database of the registry, it sends the dumps the first store already holds instead of making new ones, it keeps 4 weekly copies beside the 7 daily ones, and it is connected with Google's sign-in for devices instead of a page in the Admin, so no site changes.
- Until it is connected nothing changes: the job says "not connected yet" and `almash health` has a note, not a fault.
- `almash health` has a new line for it. That line is what `server-health` emails.
