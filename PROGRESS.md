# Uzbekgram — milestone 2 (2026-12-20)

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

## Repository status
- GitHub target: JumayevJ/Uzbekgram. Initial write access was blocked by HTTP 403; after the connector was installed on the correct account, the initial README commit succeeded.

## Limitations
- Docker engine unavailable in this workspace; used local temporary PostgreSQL instead, so Docker Compose itself remains untested.
- No public deployment, no E2EE, no distributed socket adapter or production-scale abuse controls.
- Native app, media, groups, channels, reactions and full-text search not yet implemented.

## Next tasks
1. Verify Docker Compose and CI on GitHub, including database restart persistence.
2. Add emoji reactions and conversation search with permission tests.
3. Add private media storage, then groups and channels.
