# Uzbekgram architecture

- **Web:** Next.js App Router, React client components (`apps/web/`), custom responsive CSS.
- **API:** NestJS modular monolith (`apps/api/src/`). Auth, conversation/message service, Socket.IO gateway.
- **Persistence:** PostgreSQL via Prisma ORM; versioned additive SQL migrations.
- **Authentication:** 256-bit random opaque session cookie; SHA-256 hash in DB, seven-day expiry, HttpOnly, SameSite=Lax, Secure in production. No JWT is currently required.
- **Real-time:** The `/chat` Socket.IO namespace authenticates from cookies. Socket connections join their own `user:<id>` room; events fan out to members' rooms after database writes. Browser reconnects refetch missed messages.
- **Storage:** Private media bytes in a separate PostgreSQL table for bounded MVP uploads; migrate to object storage before scale.
- **Mobile:** Expo React Native; bearer sessions share server-side hashed-session logic with web cookies. Native credentials use SecureStore.

## Message path

1. Browser sends `message:send` with `{conversationId, clientId, content}`.
2. Gateway verifies authenticated socket and applies per-socket throttle.
3. ChatService verifies membership, validates content, ensures an idempotent clientId, and creates a PostgreSQL message plus recipient receipts in a transaction.
4. Only after a successful commit, gateway emits `message:new` to each member's user room and acknowledges sender.
5. Recipient signals `message:delivered` / `message:read`; gateway verifies the recipient's receipt row, persists the status and signals the sender.
6. On reconnect, the client reloads message history and conversation summaries; offline messages remain in DB.

## Schema

- User → Session
- User ↔ Conversation via ConversationMember
- Conversation → Message → MessageReceipt
- Message ↔ User via MessageReaction (one per user per message)

`Conversation.pairKey` is a sorted, colon-delimited user ID pair and is unique. `(conversationId, senderId, clientId)` is unique for retry idempotency.

## Message updates

The additive reply migration references another message. The service checks same-conversation membership before accepting a reply. The edit/delete events check sender ownership and membership; a deletion blanks the body and retains a timestamped tombstone. Updates broadcast only to conversation members.

## Reactions and search

`message:reaction` sets or removes the authenticated user’s reaction. The server validates the emoji allowlist and chat membership, locks the message row during updates, persists the unique message/user reaction, then broadcasts a delta to participants. Deletion removes reactions within the same transaction.

`GET /api/conversations/:id/messages/search?q=...` checks membership, validates the 2–100 character query, escapes LIKE wildcard characters, excludes deleted messages and returns at most 50 newest matches. This is bounded substring search rather than indexed full-text search; benchmark large histories before scaling.

## Native and media data path

Native HTTP uses a bearer token, and Socket.IO sends it during authenticated handshake. The same session expiry and logout revocation apply. Media uses a guarded multipart endpoint; metadata is included with message history but bytes are only returned by a membership-checked attachment endpoint. Upload commits before the message event is emitted. Explicitly configured Expo push registration is session-bound; provider delivery is best effort, with generic message-free content. No durable push outbox or receipt processing is implemented.

## Closed beta hosting
A single Render Docker process group uses Caddy to forward `/api/*` and `/socket.io/*` to the API and other paths to Next.js. The public HTTPS origin is shared by browser and native clients. Both node listeners bind loopback only. Neon holds all persistent data; the Docker service has no persistent local disk. Startup applies migrations and requires a beta invitation secret; readiness checks database availability.

## Next architecture milestones

- Persistent and rate-limited HTTP auth attempt tracking
- Retry/outbox strategy for reliable multi-instance fan-out
- Forwarding, saved messages, pinned messages, indexed full-text search
- Privacy settings, account block lists, moderation and anti-spam
- S3-compatible object storage for attachments with signed URLs
- Redis Socket.IO adapter for horizontal scale only after justified
