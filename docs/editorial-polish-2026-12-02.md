# DUE editorial polish — 2 December 2026

The approved polish keeps DUE's illustration, Manrope and Space Grotesk, and
the square, triangle and circle essay-length marks. It makes the mobile
navigation and main action fit, brings library results closer to the top,
and gives reading pages calmer hierarchy and left-aligned text.

## Direction and scope

The user approved the audit's five-line direction before implementation:

- Product: short essays published after 30 days, finished or not, with history.
- Character: candid, scholarly, slightly irreverent.
- World: a working writer's desk and a small editorial archive.
- Moments: the existing illustration and actual essay titles carry attention.
- Signature: the existing Tiny, Minute and Short geometric length marks.

This standalone change starts from current main, including the accepted Red
Queens publication. Essay bodies, front matter, credits, release notes and
snapshots are unchanged. It does not activate activity capture, resolve the
legacy v1.0.1 text conflict, configure writer accounts or enable LinkedIn.
Those workstreams remain separate; activity PR #216 remains a draft.

## The nine passes

1. Spacing: shared spacing tokens, border-box sizing and bounded mobile actions.
2. Color: quieter neutral panels and hairlines, dark teal actions, ink titles;
   remove the multicolor header stripe and most decorative shadows.
3. Icons: retain the meaningful length geometry; add no icon dependency.
4. Copy: remove duplicate interface labels and simplify the Comments introduction
   while retaining the public GitHub disclosure and existing policy.
5. Type: retain both fonts; reduce competing label weight and use left-aligned
   reading text. Authorial italics remain intact.
6. Layout: keep one compact navigation row and reduce library introduction space.
7. Details: identify the active navigation item, retain focus visibility and
   correct the existing CSS conflict that kept filtered cards visible.
8. Visuals: retain the existing illustration; generate no new imagery.
9. Motion: use restrained feedback and respect reduced-motion preferences.

The first library result is at approximately 681px on a 390px viewport and
787px on a 320px viewport, compared with about 1704px in the mobile audit.
The header stays below 150px at both phone widths. The primary white-on-teal
action has approximately 5.71:1 contrast. These are measurements of the tested
build, rather than promises about every future essay or device.

![Homepage at 390px](images/editorial-home-mobile.png)

![Essay library at 390px](images/editorial-library-mobile.png)

## Validation and preservation

- `npm run qa`: passed front matter, overdue/deletion protections, word ranges,
  a fresh build, accessibility and feed validation.
- Unit suite: 95 tests passed across 20 files, using the existing disposable
  test harness to avoid source-file side effects.
- Browser suite: 47 checks passed; one desktop duplicate of a phone-only check
  was intentionally skipped. Coverage includes 320px and 390px layouts, CTA
  bounds, filtering, no-JavaScript reading, active navigation, reduced motion,
  contrast, preserved italics, metadata and local comment/share behavior.
- Three visual rounds: audit, first polish and final comparison. Final captures
  cover 1440px, 390px and 320px; no page overflow or failed requests was observed.
  Both typefaces loaded where used.
- A clean isolated checkout with the same locked dependencies produced fresh
  builds. The earlier Google Drive checkout's build stall is not claimed fixed.
- The pre-work backup, original development checkout and staged README were
  preserved. No essay Markdown, dependency lockfile or service configuration
  changed in this release.

Local audit, screenshots, measurements and raw test logs are retained under
`review/unslop-2026-12-02/` in the development workspace. The public screenshots
above were copied from the tested final build.

## GitHub Actions repair

[PR #217](https://github.com/NNNvD/DUE/pull/217) fixes the recurring Lint failure
without rewriting published content. Four pre-existing whitespace findings
are baselined by exact normalized file hash, line and rule. New findings and
edits to those files remain checked. Regression tests cover the boundary.

After merge commit `3a9f5a5563509c5c2fe871c969009dd45d3bc1b6`, main's Lint,
CI and Deploy Pages runs succeeded (46849447957, 46849448108 and 46849447966).
The recent scheduled autopublish and link-check jobs were also passing; no
second current recurring failure was found. Older failed runs remain historical.

## Credit

Applied with [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop),
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The stylesheet retains this attribution. No image prompt was used.
