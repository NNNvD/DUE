# Activity, reporting and revision-browser release

Prepared: 2026-11-29. State: validated release candidate; activation pending an existing version-history decision. Writer accounts and social automation are excluded.

## Included behavior

- Typed activity events, immutable snapshots, recoverable local change sets and first-parent reconciliation of accepted source changes.
- Producer integration for draft creation, scheduled/manual publication, CMS revision processing and contribution crediting. Snapshots and events are committed with the corresponding accepted source changes.
- Public date/type revision filters, matching revision summaries and word deltas, combined with the existing language and search controls. Private essays and their snapshots remain excluded from public output.
- Internal monthly reports with historical state, distinct-essay and revision totals, timezone boundaries, immutable editions, capture limitations and private destination checks.
- A source-commit/body-hash deployment manifest. Producer follow-up deployments build the current default branch and refuse unfinished CMS actions.

## Real baseline preview

Accepted source: `d4e5130f755fd8ae2b5f2e583ff8f40a7bd92034`.

The preview observes six published essays and one active draft. It creates seven `coverage_baseline` records, not historical starts, publications or revisions. November counts remain incomplete because prospective capture starts during November; month-end draft totals remain unknown while the month is open.

Two current published versions lack snapshots: `aesthetics-the-american-psychological-association` v1.0.0 and `why-i-do-what-i-do` v1.0.0. Initialization now preserves those current texts without claiming they were published today.

## Existing version conflict requiring review

`why-we-academics-should-stop-writing-papers` has two different bodies labelled v1.0.1. Its canonical body hash is `45dfae12bece01dc0664d7f1a13a361c4646d0ef3095ae811c161f7955960518`; the saved snapshot body hash is `376ef5bac5009811525f16daeff49e5a2d771caf3c9f371809138496a7a42326`. Neither text was changed.

By default, initialization fails on this collision. The prepared preservation option records an explicitly reviewed, exact-source/hash conflict in `data/activity/legacy-conflicts.json`. It preserves the canonical observation in `data/activity/baselines/` and the existing snapshot at its existing path, without choosing a replacement text or inventing a revision. This option has only been activated in synthetic tests while the real decision is pending.

The exception applies only to the initial baseline. It cannot waive a future snapshot collision. Further automated revision acceptance for an unresolved essay is blocked until its version history is reviewed. Monthly reports explicitly disclose the limitation and cannot claim complete coverage while it remains unresolved.

Report generation also previews reconciliation against the current committed source. Uncaptured changes, gaps or an unverifiable source force an incomplete label. A future capture cutoff is rejected. The private report identifies the source commit checked and the digest of its event inputs.

## Verification

- 116 release-only tests passed in 22 files; writer and social tests/code are absent from this release checkout.
- All 46 desktop/mobile public browser checks passed. Feedback preparation uses a stub and sends no public issue.
- The standard front-matter, overdue/deletion, word-count, build, accessibility and feed checks passed.
- Tests cover baseline snapshot creation, refusing unreviewed collisions, exact reviewed preservation of both legacy texts, refusal of future conflicting revisions and incomplete reports for uncaptured source changes.
- Four pre-existing whitespace findings are preserved using exact file-hash and line/rule baselines in `scripts/markdownLintBaseline.json`. Editing any of those files invalidates its exemption; no broad lint exclusion or published-content cleanup is used.
- The development checkout, its earlier staged README edit and unfinished writer/social work remain preserved separately. A verified archive and Git bundle were created before release preparation.

Live inspection found no main-branch protection or repository rulesets. This release does not change those permissions or claim writer isolation. Its separate candidate checks and normal PR merge are required before activation; writer access enforcement remains a later workstream.

## Activation sequence

1. Resolve the preservation-versus-reconciliation decision for the existing legacy conflict. Apply only the reviewed choice, inspect the resulting baseline/snapshot diff and verify all existing essay and snapshot Markdown is unchanged.
2. Commit the complete scoped change set, run GitHub CI and review the candidate. Keep `DUE_ACTIVITY_OBSERVER` disabled until the initialized baseline is merged.
3. Merge through the normal PR flow. Enable `DUE_ACTIVITY_OBSERVER=true` and run reconciliation; confirm an immediate retry produces no extra events.
4. Observe the actual producer/reconciliation/Pages workflow chain and verify the deployed manifest and essay body hashes. Do not simulate a public editorial change merely to manufacture a revision badge.
5. Generate the first real, partial monthly report with `npm run report:monthly -- --month 2026-11 --output <approved-private-directory>`. Review it locally; reports are never copied to the public build or Git.
6. Keep private scheduling optional. Retain the existing publication schedule, and preserve all accepted events/snapshots if a consumer is disabled or rolled back.

No real baseline exception, observer activation, merge or public deployment has been performed at this candidate stage. Production writer login, membership changes and LinkedIn remain outside this release.

Draft candidate: [PR #216](https://github.com/NNNvD/DUE/pull/216). Initial GitHub CI build and word checks passed; the lint failure on existing whitespace is addressed by the frozen-baseline follow-up. Final checks are recorded on the PR itself.
