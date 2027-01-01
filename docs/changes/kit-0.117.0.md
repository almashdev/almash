# Kit 0.117.0: answer pages, and IndexNow with no setting to forget (REQ-151, REQ-152)

- New `@almash/kit/answers` and `@almash/kit/answers/view`: one page for each question buyers ask, with its checks, its structured data, and its lines for the sitemap and llms.txt. How to wire it: `packages/kit/src/answers/README.md`.
- `indexNowKey(origin, set?)`: the site's own public key from its address. Cause: Ajar and Boook read the key from a server setting that was never set, and CleanGuys had neither the key nor its file, so none of the three ever told Bing about a page, and nothing said so.
- A brand's steps: raise the kit, add its answers, use `indexNowKey` in the minute job and in the key file. No migration.
