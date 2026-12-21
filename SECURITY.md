# Security considerations

This is a development-stage messaging MVP. **Do not deploy publicly without an independent security assessment.**

## Implemented protections

- Passwords hashed with Argon2id; no plaintext password storage.
- Session IDs generated from secure random bytes; only SHA-256 hashes are persisted.
- Cookie credentials are HttpOnly and SameSite=Lax, marked Secure in production.
- Email codes expire after five minutes. The database stores their keyed digests, enforces resend and attempt limits, and consumes an accepted code once. The first verified login to an existing account revokes its earlier sessions.
- Client cannot choose sender identity; session determines the user.
- Message access is checked against conversation membership.
- Recipient-only delivery/read receipts use a unique `(messageId, userId)` database row.
- Socket.IO origin verification on connection, origin checks on mutating HTTP requests.
- Prisma parameterized database queries; basic input validation.
- Per-connection message throttling and 4096-character message limit.
- User search returns public profile fields only.
- Reaction changes require conversation membership, use a six-emoji allowlist, and synchronize with deletion in a transaction.
- Conversation search requires membership, validates query length, excludes deleted messages and limits returned rows.
- Database uses unique constraints for idempotency and direct conversation pair uniqueness.

## Critical limitations before public launch

- **No end-to-end encryption.** Message plaintext is stored in the database.
- Recovery after loss of access to the verified mailbox and production-grade abuse monitoring are pending.
- No cross-instance WebSocket event delivery guarantee or distributed presence.
- Logout disconnects matching socket sessions on the same API instance; multi-instance revocation is not implemented. Expiring sockets are disconnected locally.
- Basic in-memory login/register throttling exists; distributed brute-force protection, content-abuse, spam, anomaly, and moderation monitoring are not implemented.
- Media uploads have signature and size checks, but no malware scanning, upload quotas or full file validation; use only in controlled environments. PostgreSQL media storage is not appropriate for large-scale or public deployments.
- Closed beta deployment requires an HTTPS origin. Email-only mode requires the Brevo sender, API key and OTP secret. The legacy mode requires a long invitation secret.
- Native bearer login uses server-side hashed sessions; the app stores credentials in OS-backed SecureStore. Push tokens are session-bound; actual push delivery and device-level security have not been audited.
- TLS, reverse proxy, secret rotation, backups and disaster recovery need a production deployment design.
- No external penetration test or load test performed.
- The Docker Compose development database password is unsuitable for deployment.

## Required deployment changes

- Use HTTPS and set a correct trusted `WEB_ORIGIN`. Native release clients require HTTPS.
- Set a strong unique `POSTGRES_PASSWORD` and protect environment variables.
- Deploy behind a hardened reverse proxy; never expose database directly.
- Configure persistent encrypted backups, application monitoring and alerts.
- Implement rigorous login throttling, device/session management, validation and security headers.
- Replace in-process presence with a shared system if deploying multiple API nodes.
