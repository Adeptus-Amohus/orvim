# Project colors and menu follow-up — 5 December 2026

Cause: Vite production CSS lowered light-dark() into --lightningcss-light/dark variables driven by prefers-color-scheme. Inline colorScheme changes do not switch those generated variables. Existing explicit theme fallbacks kept base surfaces light, while new project column/tag rules used OS-dark values. Development screenshots did not exercise that compiled CSS path.

Fix: explicit project palette variables keyed by data-rendered-appearance. Project stage fills/dots and status/priority tags follow the selected app appearance. No private compiler variables or changes to other sections.

Project selection and creation share one folder icon beside project header actions. Popover includes + Project and existing project options, supports Escape/outside close, selection, and focus return from creation. Available even with zero projects.

Documents are existing text notes without URL or attachments; Links are records with a URL (including URL plus attachments); Files is the clearer label for the previous Materials tab, which filters records with attachments and no URL. No data migration, duplicated records or storage changes.

Checks: npm run build passes; project-production-colors.mjs checks actual built CSS for OS light/dark x selected app light/dark plus icon menu/create/Escape/focus. project-interface-browser and project-refinement-browser pass, preserving color/conversion/repeats/priority/JSON round-trip, permanent tabs, long lists and drag behavior. Physical Android and full native scenarios not checked in this follow-up. Local previews only; no publication/version change.
