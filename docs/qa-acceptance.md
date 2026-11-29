# QA: v1 acceptance checklist

Use this checklist before releasing the "v1 — Comments-only public site" milestone. Run the automated bundle first, then walk through the manual flows that require human verification.

## Automated bundle
- `npm run qa` (runs word/length validation, build, accessibility audit, and feed validation).
- `npm test -- --run` runs lifecycle tests in a disposable workspace. For the current development pass, append `--exclude '**/linkedinPublisher.test.mjs'` to leave LinkedIn deferred.
- After building, run `npx --no-install playwright test` for desktop/mobile browser checks.
- Confirm CI `pages.yml` still deploys successfully on a fresh push to `main`.

## Manual end-to-end checks
- **Public surface**: verify no "start an essay" / "suggest change" CTAs remain. Drafts render read-only with countdowns and no interaction paths.
- **Feedback preparation**: published essays prepare a prefilled GitHub issue. Verify intent/name/comment validation and the issue's title, public essay URL and body with a stubbed window opener. An actual issue submission is a separate external action.
- **Moderation + publication**: use synthetic reviewed comment records to verify Unmoderated, Not yet implemented, Implemented and Rejected states and moderation notes. The optional serverless handler has its own explicit deployment/live-verification procedure in `docs/comment-intake.md`.
- **Search + filters**: load the essay browser, run a keyword search, toggle length/author/completeness filters, and confirm the countdown timers refresh on dynamically rendered draft cards.
- **Accessibility behaviors**: keyboard the nav, skip link, and controls (comment form, filters, share buttons). Spot-check headings, form labels, focus states, and color contrast for issues not caught by the automated audit.
- **SEO + share**: view source for a published essay and confirm canonical URL, meta description, and JSON-LD payload reflect the essay data. Exercise share buttons (copy-link, Mastodon, X/Twitter, LinkedIn) for correct prefilled text and links.
- **Feeds + sitemap**: open `/feeds/feed.xml`, `/feeds/feed.json`, and `/sitemap.xml` to ensure URLs and versions reflect the latest published essays.
- **Revisions**: match an earlier major revision while a newer minor revision falls outside the selected period. Combine language/date/type filters, clear them, and check the no-JavaScript summary and history link.
- **Activity privacy**: hidden essays and their old snapshots must be absent from pages, search JSON, feeds, sitemap and `deployment.json`. Reports remain in the approved private directory outside the checkout.
- **Deployment evidence**: compare `deployment.json` with the canonical page's `due-essay-hash` marker. Observe the actual GitHub deployment before calling a release verified.

## Rollback + ownership
- The scheduled publication workflow owns the existing deadline commitment. Preserve it when changing reporting, authoring access or feedback preparation.
- Keep the activity observer disabled until its prospective baseline is reviewed and initialized. Rollback must preserve event IDs, snapshots and delivery evidence.
- The approved public feedback route is prefilled GitHub issues. Changes to optional serverless intake or giscus require their own configuration and acceptance checks.
