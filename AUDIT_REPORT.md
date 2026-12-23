# Android verification audit

## Scope: 0.5.1 to 0.5.2

- Confirmed native defect: Android API 35 keyboard overlays the 0.5.1 email input and submit action at 320 dp. Browser viewport simulation had not reproduced this.
- Fix implemented: Android keyboard avoidance with safe-area offset for sign-in, chat and profile. Native keyboard checks passed at both widths/themes. All four automated TalkBack-bound control runs passed; 320 dp dark passed on retry. Evidence: https://github.com/JumayevJ/Uzbekgram/actions/runs/51033264920.
- Passed locally: mobile TypeScript, Android Expo bundle, three structure tests, API and web production builds.
- Native tests use a standalone release APK and real Android Gboard/TalkBack. The observer injects control taps while verifying TalkBack is bound; this is not a human gesture or speech-quality test. Their HTTPS server is an isolated in-memory test fixture. They do not verify production email, live Socket.IO delivery or physical devices.
- No schema changes, database writes, credential changes or deployed server changes in this task.
- The APK workflow uses beta/debug signing. Store distribution signing, physical devices, Uzbek speech pronunciation and iOS remain outside the current verification.

## Web GUI refresh

Six Chromium viewport/theme combinations passed using isolated HTTP fixtures. Web/API production builds and structure tests passed. Native dialog focus/Escape and profile save were exercised. The initial UI implementation used local fixtures; hosted verification is recorded below.


## Hosted verification — 2026-12-23

- Render confirmed deploy `dep-dclqp761egvs73cvdlv0` live for commit `daa1e0ba9ed63f72ed8b7ee34e1cded7921b32db` at 11:14:20 UTC.
- Real hosted login/register pages passed Chromium smoke checks at 320/390/1440 px, including the new logo, keyboard focus, 400 px-high viewport, no horizontal overflow/runtime errors and unauthenticated chat redirect. API readiness returned 200 with `{"ok":true}`; protected API routes returned 401.
- All six 320/390/1440 px light/dark GUI scenarios passed again using the deployed assets and isolated HTTP fixtures. These exercised email-code errors, chat discovery/filtering, profile saving, reply context and offline protection without writing to Neon.
- The first smoke check ran during rollout and correctly rejected the old instance's missing `/brand.png` (404). After Render reported `live`, the complete check passed. This was rollout timing, not a code defect.
- CI runs 51317964397 and 51317964360 passed against separate disposable PostgreSQL instances, covering API, Socket.IO, authentication, browser regression and the deployed Docker configuration.
- Startup found seven migrations with none pending. Runtime error-log query after rollout returned no errors. No reset/seed, credential changes or schema changes were made.
- The hosted checks did not send email, create an account, save a profile or send a real message. Authenticated production email/chat remains outside this verification; those behaviors were exercised in isolated CI or HTTP fixtures. Screenshots contain only the public login page.
