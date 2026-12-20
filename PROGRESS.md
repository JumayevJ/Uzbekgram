# Uzbekgram — milestone 4 (2026-12-20)

## Implemented and verified on temporary PostgreSQL 16.16
- Original authentication, user discovery, private conversations, message send and persistence.
- Authenticated Socket.IO handshake, room isolation, logout revocation, expiration timer and presence snapshot.
- Atomic read/delivery receipt updates, duplicate receipt suppression and conversation-bound pagination cursors.
- Additive reply migration, same-conversation reply validation, owner-only edit/delete, live updates and deleted-message tombstones.
- Frontend stale-response guards, receipt visibility handling, pagination scroll restoration, reply/edit/delete UI.
- Dependency lockfile; reproducible npm ci in Docker/CI.
- Production API and Next.js builds succeeded. Both PostgreSQL migrations applied successfully.
- Live integration scenario passed: 3 accounts, unauthorized API/socket denial, message delivery, persistence, duplicate prevention, reply, owner-only edit/delete, offline recovery and logout revocation.
- Three structure checks passed. Browser scenario passed on Chromium: two independent registered sessions, desktop 1280×820 and mobile 390×844, messaging, reply/edit/delete, no horizontal overflow, history after reload.

## Milestone 3
- Additive MessageReaction migration with composite primary key, foreign keys and emoji allowlist.
- Persistent reactions, replacement/removal, member-only live events, tombstone cleanup and row locking against concurrent deletion.
- Chat-scoped case-insensitive literal substring search; 2–100 characters, up to 50 results, deleted messages omitted.
- Responsive search panel and accessible reaction controls.
- Production API/web builds, three structure checks, temporary real PostgreSQL migration run, live integration and Chromium desktop/mobile test passed.
- Integration checks cover authorization, invalid emoji, reaction persistence/replacement/removal, wildcard escaping, search after deletion and reaction denial on tombstones.

## Milestone 4 — native mobile foundation
- Expo React Native Android/iOS app: register/login with bearer sessions stored in SecureStore, user search, conversations, real-time text, history, receipts, reactions and dark/light theme.
- Private media uploads (JPEG/PNG/MP4/M4A/MP3/Ogg, 8 MiB) persist bytes in PostgreSQL; membership-checked download; metadata-only history; deletion removes attachment. Mobile picker, microphone recording, and OS share sheet UI.
- Push registration bound to active mobile sessions; opt-in Expo push sender with generic payload. External provider disabled by default; Firebase/APNs and device delivery unverified.
- Android and iOS JS bundles and mobile TypeScript checks passed; real native devices and iOS signing not verified. Android APK workflow configured; output pending GitHub Actions.
- API and Web production builds passed, all five additive/initial migrations applied, 3 structure checks and 2 real API/socket tests passed, desktop/mobile Chromium regression passed. Native bearer auth, unauthorized media access, invalid signatures, real binary persistence/download and push token registration tested.
- No public API deployment; requires configured HTTPS server. Native mobile app not yet tested on physical devices.

## Repository status
- GitHub target: JumayevJ/Uzbekgram. Verified v0.2 main commit: 8d642ae131e0845f69b9a0b8cc5bf9a3ed6e2081. Verified v0.3 main commit: 7f1a8aa8afab60a0d4d0139c205e14ca72547cf1. Milestone 4 prepared for non-force update.

## Limitations
- Docker engine unavailable in this workspace; used local temporary PostgreSQL instead, so Docker Compose itself remains untested.
- No public deployment, no E2EE, no distributed socket adapter or production-scale abuse controls.
- Groups, channels, forwarding, saved messages and indexed full-text search not yet implemented. Search results are capped at 50; no jump-to-message or search pagination. Reactions support six emojis and one per user per message.

## Next tasks
1. Verify Docker Compose and CI on GitHub, including database restart persistence.
2. Add forwarding, saved messages and pinned messages with permission tests.
3. Verify Android APK and physical device, configure push credentials and HTTPS API; move media to private object storage before production. Then groups and channels.
