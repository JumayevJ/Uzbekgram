# Uzbekgram web audit

## Web GUI refresh

Six Chromium viewport/theme combinations passed using isolated HTTP fixtures. Web/API production builds and structure tests passed. Native dialog focus/Escape and profile save were exercised.

## Hosted verification — 2026-12-23

- Render confirmed deploy `dep-dclqp761egvs73cvdlv0` live for commit `daa1e0ba9ed63f72ed8b7ee34e1cded7921b32db` at 11:14:20 UTC.
- Real hosted login/register pages passed Chromium smoke checks at 320/390/1440 px, including the new logo, keyboard focus, 400 px-high viewport, no horizontal overflow/runtime errors and unauthenticated chat redirect. API readiness returned 200 with `{"ok":true}`; protected API routes returned 401.
- All six 320/390/1440 px light/dark GUI scenarios passed again using the deployed assets and isolated HTTP fixtures. These exercised email-code errors, chat discovery/filtering, profile saving, reply context and offline protection without writing to Neon.
- The first smoke check ran during rollout and correctly rejected the old instance's missing `/brand.png` (404). After Render reported `live`, the complete check passed. This was rollout timing, not a code defect.
- CI runs 51317964397 and 51317964360 passed against separate disposable PostgreSQL instances, covering API, Socket.IO, authentication, browser regression and the deployed Docker configuration.
- Startup found seven migrations with none pending. Runtime error-log query after rollout returned no errors. No reset/seed, credential changes or schema changes were made.
- The hosted checks did not send email, create an account, save a profile or send a real message. Authenticated production email/chat remains outside this verification; those behaviors were exercised in isolated CI or HTTP fixtures. Screenshots contain only the public login page.
