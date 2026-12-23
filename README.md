# Uzbekgram — real-time messaging MVP

An original Telegram-inspired web messaging platform built with **Next.js, NestJS, Socket.IO, PostgreSQL and Prisma**. This repository contains **source code for an MVP**, not a production-certified service.

## Included today (v0.5 beta preparation)

- Email + password account registration, login, logout and persistent opaque-cookie sessions
- Argon2id password hashing; private server-side session token hashes
- Profile editing (first name, last name, bio)
- Username/name search backed by PostgreSQL
- Race-condition-aware one-to-one conversations with unique participant pair keys
- Real-time direct text chat via authenticated Socket.IO
- Persistent message history, cursor pagination, offline message sync after reconnect
- Client-message UUID idempotency and database uniqueness constraints
- Typing indicators; online/offline presence; sent/delivered/read receipts
- Unread message badges, timestamps, responsive desktop/mobile UI, light/dark themes
- Reply to messages, edit own messages, delete own messages for both participants
- Persistent emoji reactions (six options, one per participant per message), live reaction updates
- Case-insensitive literal message search within the selected private conversation (up to 50 recent matches)
- Socket authentication before connection, logout disconnection, receipt consistency
- PostgreSQL migrations, dependency lockfile, local Docker Compose, API/WebSocket and browser tests, CI workflow

## Native mobile app

See [mobile/README.md](mobile/README.md) for the Expo app and Android test APK. The beta build preloads the hosted HTTPS server. Physical device testing is still pending.

## Hosted closed beta
The [hosted closed beta](https://uzbekgram-beta.onrender.com) uses Render Free and the existing Neon database. A private invitation code is required for registration. Web, REST and Socket.IO share the same HTTPS origin. See [deploy/README.md](deploy/README.md) for the setup.

## Requirements

- Docker Desktop with Docker Compose (recommended), or Node.js 22 + PostgreSQL 16
- Internet access to download dependencies and Docker images on the first run

## Quick start

From the project root:

```bash
# Development credentials in docker-compose.yml are for localhost only.
docker compose up --build
```

Open **http://localhost:3000**. The API health endpoint is **http://localhost:4000/api/health**.

The first run executes `prisma migrate deploy` automatically. All incremental migrations are additive and the initial migration remains unchanged. PostgreSQL data lives in the `pgdata` Docker named volume. **Do not run `docker compose down -v` unless you intend to delete all local database data.**

For testing, register **two different users** in two independent/incognito browser sessions; find each other by username and exchange messages.

## Native development (without Docker)

1. Copy `.env.example` to `.env` and update the database connection string.
2. Ensure PostgreSQL is running; create the `uzbekgram` database and user.
3. Run `npm ci` from the repository root.
4. Run `npm run db:generate --workspace @uzbekgram/api` and `npm run db:deploy` (with `DATABASE_URL` provided to each command).
5. In two terminals, run `npm run dev:api` and `npm run dev:web`.
6. For the web frontend set `NEXT_PUBLIC_API_URL=http://localhost:4000`.

The API requires `DATABASE_URL`, `WEB_ORIGIN` and optionally `PORT`. Environment variable loading depends on the process environment; for Node 22, run the API with `node --env-file=.env` in a custom script if needed. Docker Compose supplies all required values automatically.

## Owner admin

The owner signs in with `jumayevdev@gmail.com` and opens **Admin panel** from the account menu or `/admin`. Set `UZBEKGRAM_OWNER_EMAIL` on the API only if the owner address changes. The API checks the authenticated account server-side; hiding the UI link is not the access control.

The owner can rename accounts, explicitly claim an occupied username (the former owner receives a new unique name), close accounts, and read paginated private message history. Every admin history read and account/username change is recorded in `AdminAuditLog`; message content and session credentials are not copied into audit records. Closing an account revokes sessions and push devices, anonymizes profile/email, and preserves old messages. The additive `20261224_admin_controls` migration is applied by the normal `npm run db:deploy` deployment step.

## Guruhlar va kanallar

Suhbatlar yonidagi **Guruhlar** bo‘limidan yangi guruh ochib, kamida bitta mavjud foydalanuvchini tanlang. Guruh a’zolari xabar yuboradi. **Kanallar** bo‘limida egasi kanal nomi/tavsifini yaratadi; boshqa foydalanuvchilar katalogdan kuzatadi, faqat kanal egasi postlaydi. `20261224_community_spaces` migrationi eski direct chatlarni saqlaydi va ularni `DIRECT` turida qoldiradi.

## Tests

```bash
npm run check:structure
# After dependencies installed and Docker stack running:
UZBEKGRAM_LIVE_TEST=1 npm run check:live
# Install Playwright Chromium, or set CHROMIUM_PATH to an installed binary:
npx playwright-core install chromium
UZBEKGRAM_BROWSER_TEST=1 npm run check:browser
```

`check:structure` verifies project manifests/schema, not runtime behavior. `check:live` uses three independent accounts to test basic API authorization, authenticated WebSockets, actual message delivery/persistence and idempotency.

## Security notes

Private chats are **server-managed**, not end-to-end encrypted. The owner can read message history from the admin panel; each history read is audited. Users are told this on sign-in and on the privacy page. Do not call this product E2EE or production-ready. Use TLS, production secret management, backups, stronger anti-abuse controls, monitoring, and a security review before public release. See `SECURITY.md`.

## Next features

1. Test the admin migration and authorization/deletion/audit flows on an isolated PostgreSQL cluster, then deploy the migration and verify on Render.
2. Implement forwarding, saved messages, pinned messages and expanded search.
3. Add S3-compatible private media storage and safe uploads.
4. Add group chats, channels, browser notifications and mobile push later.

See `PROGRESS.md` for verified versus unverified status.
