# Design return and selection-safe dialogs — 5 December 2026

Supersedes the shared-surface changes in INTERFACE-POLISH.md. Version stays 0.4.55 for local preview, no publication.

Restored the original Life, Thoughts and Database layout by removing the overrides introduced in interface-polish.css. Kept the finance search field correction. Projects now use the same rounded panels and segmented tabs as the established app; selection/creation, sorting and table grouping remain.

Completed project cards hide the priority control without clearing the record's priority, so reopening a task preserves it. During drag, the receiving column no longer has a large rectangular outline/shadow. The insertion line is 2 px; focus is cleared from the mouse-dragged source title, and the text-only preview is retained.

Dialog close issue: a mouse down inside a text input and mouse up on the backdrop produces a click retargeted to the backdrop. Checking only click.target closed the dialog. A shared installBackdropClose handler now tracks pointer origin. Backdrop clicks close only when the press also began on the backdrop; synthetic/keyboard clicks remain supported. WeakSet prevents duplicate registration when a feature dialog and the runtime both install handlers. Installed in runtime, upgrades, usability, database, experience, training, rest timer and rounded pickers. Escape and explicit close buttons retain existing behavior.

Tests: dialog-selection-browser uses real mouse movements and asserts a selected text range, unchanged text and open dialog after release outside, then verifies a normal backdrop click closes. Covered task capture, project description and material name. It also checks completed priority is invisible but preserved in storage. Existing interface-polish-browser now checks insertion line <=3px and no drop-target shadow. Full UI and interaction regressions run; results and final Windows binaries are recorded in .artifacts/design-return-qa/REPORT.md.

Coverage is Chromium test harness with synthetic data and mocked native services; not physical Android/IME or a native WebView2 test.
