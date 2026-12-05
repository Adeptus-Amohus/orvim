# Interface polish — 5 December 2026

Local follow-up to project preview 06033ac; no release publication, site update or version bump.

- Removed the Documents tab. Existing non-URL project notes remain accessible under Files; attachment and URL records are retained. No migration or deletion.
- Replaced cloned interactive drag ghosts with a small text-only preview. Cloning generated rounded-control triggers previously caused duplicate fields/buttons. The ghost contains no form controls; insertion indicator is 6 px instead of full card height.
- Task titles and empty card surfaces initiate pointer dragging after a movement threshold; ordinary clicks still open editors. Table rows no longer require the far-right handle. Existing checkbox, status, priority and menu interactions remain separate.
- Table combines planned/active tasks into one pending group. Only done has a separate heading. Removed minimum column heights and internal column scrolling in table mode, which caused large gaps between statuses.
- Sort by status, date/time and priority via column headings; click again to reverse. Task heading restores manual order. Dragging returns to manual ordering and persists record order. The selected sorting mode lasts for the current runtime; manual order persists across reload.
- Small chevron left of project title opens selection/creation. Removed redundant header actions; clicking the title still opens project editor with deletion available there. Focus outline is keyboard-only and follows the title width.
- Life overview uses compact aligned tiles and a separate check-in row. Thoughts, Life and Database content panels have quiet surfaces, fewer borders and smaller container spacing. Textarea padding and line heights remain intact. Finance search has a soft background and subtle focus border without the native heavy inset outline.

Checks: npm run build/typecheck, npm run test:ui, 74 interaction-browser checks, English audit, project-interface-browser (color/conversion/repeats/JSON round-trip), project-refinement-browser (1000 tasks, widths/themes, drag), actual production CSS light/dark combinations, and interface-polish-browser (sort directions, title drag, ghost cleanliness, 6px slot, persisted ordering, project actions, 3 pages x 2 widths x 2 themes, finance focus). General browser audit result and binaries are recorded in .artifacts/interface-polish-qa/REPORT.md.

All screenshots are Chromium with synthetic data and mocked native services. This pass does not validate physical Android touch/keyboard or installed WebView2 behavior. Native Windows installer is prepared for local viewing; no claim of native test coverage from browser checks.
