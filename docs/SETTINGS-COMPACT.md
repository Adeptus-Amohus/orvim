# Project arrow and compact settings — 5 December 2026

Local preview, version 0.4.55; no publication or website update.

Project header now places the existing switcher immediately after the title in a flex row. Title still opens the editor; arrow opens project selection/creation. The menu is anchored to the row and stays within the viewport at desktop/mobile widths.

Data settings now have three disclosures instead of six: Backups and transfer (original backup, USB transfer and LAN sections), Application (updates and about/licenses), Delete data (existing protected action). Existing sections, IDs, listeners, import/export controls and confirmation dialogs are moved, not recreated. Personal day and the four top-level settings tabs are retained. Multi-section groups have visible internal headings and thin separators without another disclosure layer.

Checks: settings-compact-browser verifies arrow placement at 1280/390 px, selection/creation access, 3 disclosures containing all 6 original sections, unique retained control IDs, visible transfer/LAN controls, two themes/two widths, and unchanged task/event records. General browser audit: 208 checks, 0 failures/runtime errors. English audit passed. Full UI suite and final build status are in .artifacts/settings-compact-qa/REPORT.md. Existing structural regression was updated from 5+ disclosures to exactly 3 with all 6 sections retained.

Screenshots and tests use Chromium with synthetic data and mocked native services. Physical Android, keyboard/IME and native WebView2 runtime are not covered. Installer is prepared for local viewing, not automatically installed.
