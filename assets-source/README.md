# Source assets (not bundled)

Files here are kept for provenance and regeneration only. They are **not**
copied into `dist/` and are not embedded in the Windows or Android builds.

- `sounds/candidates/` — synthesized notification-sound candidates produced by
  `scripts/*notification-candidates.py`. The shipped sounds live in
  `public/sounds/notifications/`; `tests/notifications.test.mjs` checks they
  match the selected v4 candidates byte for byte.

Original project audio, Apache-2.0 (see `NOTICE`).
