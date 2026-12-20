# Uzbekgram architecture

- **Web:** Next.js App Router, React client components (`apps/web/`), custom responsive CSS.
- **API:** NestJS modular monolith (`apps/api/src/`). Auth, conversation/message service, Socket.IO gateway.
- **Persistence:** PostgreSQL via Prisma ORM; versioned initial SQL migration.
- **Authentication:** 256-bit random opaque session cookie; SHA-256 hash in DB, seven-day expiry, HttpOnly, SameSite=Lax, Secure in production. No JWT is currently required.
- **Real-time:** The `/chat` Socket.IO namespace authenticates from cookies. Socket connections join their own `user:<id>` room; events fan out to members' rooms after database writes. Browser reconnects refetch missed messages.
- **Storage:** Text messages only in the initial milestone. No binary attachments in DB.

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

`Conversation.pairKey` is a sorted, colon-delimited user ID pair and is unique. `(conversationId, senderId, clientId)` is unique for retry idempotency.

## Message updates

The additive reply migration references another message. The service checks same-conversation membership before accepting a reply. The edit/delete events check sender ownership and membership; a deletion blanks the body and retains a timestamped tombstone. Updates broadcast only to conversation members.

## Next architecture milestones

- Persistent and rate-limited HTTP auth attempt tracking
- Retry/outbox strategy for reliable multi-instance fan-out
- Reactions, forwarding, saved messages, full text search
- Privacy settings, account block lists, moderation and anti-spam
- S3-compatible object storage for attachments with signed URLs
- Redis Socket.IO adapter for horizontal scale only after justified
