# Workspace follow-up — 5 December 2026

Local 0.4.55 preview based on 1a2599e. No publication/site update.

Project menu overflow is visible above adjacent cards. Templates and All Tasks entry points are removed from the UI; legacy template data remains in backups for compatibility. Search has section, completion state, project and date filters, including empty-query filtered browsing. Completed home task titles are struck through.

Thought capture accepts a topic immediately and saves it with the draft. Conversion to task/event removes the source thought after successful creation, copies text/material IDs/topic metadata, and keeps the existing undo restoration path. Conversion hints now describe the move correctly.

Desktop pointer-fine schedule uses 72px/hour versus 36px on phones; viewport, timeline, event geometry, now line, scrubber, scroll and drag calculations share the scale. Width media changes invalidate paint. Sleep quality/note are visible; quick-hour examples and the numeric example placeholder are removed from the UI.

Project gear edits per-project statuses/priorities (name, color, count, max 12 each). Statuses map to existing planned/active/done semantics, priority levels retain legacy none/high/medium/low compatibility. Optional workflow + workflowStatus/workflowPriority metadata is stored with records. At least one open and one completed status is required. Removed definitions fall back without deleting tasks. Forms, board, table and sorting use the definitions. Backup validation rejects malformed workflow settings before mutation. Priority remains hidden for completed records.

Database opens directly in the current collection with a name/arrow picker, including create/reorder controls. Opening normal collections from the separate project-materials tab resets the special collection correctly. All collection records and stored order remain intact.

Verification: npm run build/typecheck and full npm run test:ui; 208-check general browser audit; 74-check interaction audit; English audit; selection-safe dialogs. workspace-followup-browser covers menu hit-testing beyond hero bounds, removed entry points, desktop geometry, workflow labels/count/colors/core state/reload/form options, topic and source-thought removal, filtered search, visible sleep fields, populated collection dropdown/materials-to-collections navigation, full JSON project/task/thought round-trip and malformed workflow import rejection without changing records.

Screenshots and tests are Chromium with synthetic data and mocked native services. Physical Android/IME, native WebView2, external AI interpretation of custom status names, notifications and real USB/LAN are not verified in this change. Native installer is built for local viewing only.

QA files: B:/Projects/Orvim/.artifacts/workspace-followup-qa. Native build/hash/source metadata: build-info.json. Existing Vite chunk-size and OpenSSL PDB warnings remain.
