# Remaining mobile priorities

1. Native 0.5.2 keyboard/TalkBack-bound matrix completed (four configurations). Preserve these checks for subsequent changes.
2. Recheck on a physical Android device with the user's real keyboard, large font settings and Uzbek speech engine; retain native emulator regression in CI.
3. Follow the existing backend roadmap in PROGRESS.md. Do not rerun completed migrations or seed production data.

Keep Android APK build artifacts traceable to commits. Native IME verification is required for future keyboard changes; a resized browser alone is insufficient.

## Web next steps

- Completed: web refresh deployed to Render (`daa1e0b`), public mobile/desktop smoke checks and isolated CI passed on 2026-12-23.
- Next: verify the authenticated hosted email-to-chat flow using an authorized existing account; public smoke tests intentionally do not create production records.
- Extend keyboard/screen-reader checks to conversation menus and message actions.
