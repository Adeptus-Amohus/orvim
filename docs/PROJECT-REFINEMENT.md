# Projects interface refinement — 5 December 2026

This supersedes the visual composition described in PROJECT-INTERFACE.md. Candidate branch: codex/projects-interface; base 7e98cb5519545d8ab5a731e37d5bd7be8252b0f9. App version remains 0.4.55 for local preview; no release publication or website update.

- Compact selector and project header; progress and next task share a summary row. The next-task preview is limited to two lines; its button opens the complete record. Full task titles remain wrapped in cards and table rows.
- Permanent Tasks / Docs / Links / Materials tabs outside the hero. Empty tabs explain what to add and retain existing add/from-database actions. Existing material records and URL-with-attachment classification are preserved.
- Table order: Task, Status, Date/time, Priority, compact actions. Property tags use the existing accessible picker, native validation and persistence handlers. Colored tags distinguish priority and status in both themes; no generic dropdown border/arrow in project rows.
- Board title is larger, date secondary, property tags share a row. Existing task completion, actions and drag handle remain. Checkbox has an expanded hit area. Completed titles are struck through.
- CSS changes are scoped to projects. Existing color forms, description size, repeats, templates and data schema are retained. No new dependencies, Markdown, timeline or assignees.

Verification

- npm run build and npm run test:ui passed. Existing large-chunk warning remains.
- Chromium browser audit: 208 checks, zero failures/runtime errors; interaction audit: 74 checks passed; English audit passed. Native services mocked.
- project-interface-browser: creation/color/conversion/repeats/description/priority/persistence and JSON export/import passed; 6 palette renders at DPR 1/1.25/1.5.
- project-refinement-browser: actual tag-picker clicks, status/priority updates, completion toggled twice, reload persistence, empty tabs and add editor, 1000 synthetic tasks, long RU/EN titles, widths 390/900/1440, light/dark, no page horizontal overflow; real mouse drag to another column with state assertion passed.
- Screenshots were inspected. They are Chromium test-harness renders on synthetic data, not Android APK screenshots. Actual OS font scaling, physical Android touch/keyboard and installed Windows runtime are not covered by these browser tests. No claim that Windows pixelation was reproduced or fixed.
- Final binaries, source commit, SHA256 and any additional Windows observations are recorded separately in .artifacts/projects-refinement-qa/REPORT.md and build-info.json.
