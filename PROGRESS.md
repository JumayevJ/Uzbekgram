# Uzbekgram — closed beta progress

## Web GUI refresh

- Web-only changes: shared green Uzbekgram branding, readable conversation/message typography, larger controls, unread filter and search entry points. Native Android code and API contracts are unchanged.
- Profile uses a native modal dialog with keyboard focus containment, Escape dismissal and scrolling on short screens. Fixed saved light theme being overwritten during initial rendering.
- Passed: web TypeScript/production build, API production build, 3 structure tests, and six Chromium GUI configurations (320, 390, 1440 px; light/dark). Scenarios: invalid email code, unread filtering, people search, profile save, short-screen dialog/Escape, reply context, offline-send protection and no horizontal overflow/runtime errors.
- GUI tests use isolated HTTP fixtures; live email/socket/database integration was not rerun for this UI-only change. `node tests/web-gui.mjs` with the web server running; set CHROMIUM_PATH and UZBEKGRAM_WEB_URL as needed.
- Render deployment completed on 2026-12-23: [deploy dep-dclqp761egvs73cvdlv0](https://dashboard.render.com/web/srv-dck1g9ugekts739lrcc0/deploys/dep-dclqp761egvs73cvdlv0) is live for `daa1e0ba9ed63f72ed8b7ee34e1cded7921b32db` on `main`. This is the web-only cherry-pick of `edab658`; web/API/deployment source matches the tested GUI branch. No mobile changes were merged in this deployment.
- Live read-only Chromium checks passed at 320/390/1440 px: HTTPS readiness, logo loading, login/register layout, keyboard focus, button reachability at 400 px height, unauthenticated API rejection and protected-chat redirect. No overflow or browser runtime errors. [Before/after screenshots](https://github.com/JumayevJ/Uzbekgram/tree/main/docs/web-gui/hosted).
- All six GUI configurations were also rerun against the deployed web assets with intercepted HTTP fixtures: OTP errors, filtering/search, profile save/Escape, reply context and offline-send protection passed. These are UI checks, not authenticated production messaging.
- [Main CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/51317964397) and [container CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/51317964360) passed for the deployed commit, including isolated PostgreSQL/API/Socket.IO/browser checks. Render startup reported seven migrations and no pending migration; post-live error log query returned no errors. No production test accounts/messages, secret changes, schema changes or reset were performed. Live authenticated email and messaging were not repeated in this deployment.

## Android keyboard and TalkBack regression — 0.5.2

- Installed the published 0.5.1 release APK on a real Android API 35 Google APIs x86_64 emulator in GitHub Actions. At 320 dp width Gboard covered the email field and action; the container did not shrink, so the existing compact-header condition never activated. Evidence: [0.5.1 emulator run](https://github.com/JumayevJ/Uzbekgram/actions/runs/50949690863).
- Added Android `KeyboardAvoidingView` height behavior and safe-area offset to sign-in, chat and profile. OTP requests keep native input focus, and decorative code cells paint above the input to prevent a second visible copy of the digits. Version 0.5.2 / version code 4 preserves the six-cell input, persisted theme and existing API/session contracts. No backend, migration or production database changes.
- Mobile TypeScript, Android Expo export, three structure checks and separate API/web production builds passed locally. The root build wrapper cannot resolve npm in this Windows bootstrap; both workspace builds ran successfully through the same npm CLI directly.
- The [final APK build](https://github.com/JumayevJ/Uzbekgram/actions/runs/51019951028) passed for `b5232a9`. All four [native emulator runs](https://github.com/JumayevJ/Uzbekgram/actions/runs/51033264920) passed at 320/390 dp in light/dark, including the 320 dp dark retry. Email and invalid-code handling, profile persistence, chat composer bounds, and code/profile controls with TalkBack bound were checked. Test fixtures live only in the disposable runner, with no real email delivery or database credentials. These are injected-control checks with the real TalkBack service bound; human gesture recognition and spoken Uzbek pronunciation are not verified.

- APK SHA-256: `7d4daa2d7a2eada13c592b1ab415bf26fa1c87dbee3900c3c48040752e894250`. [Native before/after screenshots](mobile/screenshots/0.5.2). APK/evidence hashes matched. The Actions release token returned 403; publication uses the existing authenticated GitHub connection. Release: https://github.com/JumayevJ/Uzbekgram/releases/tag/android-v0.5.2.

## Android interface 0.5.1

- Continued from `email-code-mobile-ui` at `194d565`, two commits ahead of `main`. The email-code, session and messaging API contracts are unchanged.
- The sign-in form uses a compact header when the available height drops below 510 px. Profile fields scroll independently of the save button. The inbox combines the logo, title and connection status into one row. A message's text and timestamp share a single action target, and the composer displays Send when there is text to send.
- Browser simulations passed at widths of 320 and 390 px in both light and dark themes. Each exercised email-code rejection, resend and paste, unread filtering, starting a chat from a search result, send, reply and profile save. With 55 fixture messages, an incoming message preserved the reading position. A long name and a 153-message unread count were also tested at 320 px.
- The email and code inputs, confirm button and profile save button were checked in a 350 px-high simulated viewport. Native modules, socket events and API responses used local fixtures. On-device soft-keyboard behavior and TalkBack have not been verified.
- Mobile TypeScript, Android Expo export, three structure checks and API/web production builds passed. [Before/after screenshots](mobile/screenshots/0.5.1) compare the same fixtures and viewport on 0.5.0 and 0.5.1.
- The [GitHub Android build](https://github.com/JumayevJ/Uzbekgram/actions/runs/50946930847) passed for `601fed7`. The workflow checked the Render origin in the APK and uploaded [Uzbekgram Android 0.5.1](https://github.com/JumayevJ/Uzbekgram/actions/runs/50946930847/artifacts/17499634712) (version code 3). GitHub reports artifact expiry on January 5, 2027.

## Android interface 0.5.0

- The Android interface has a shared light and dark palette, a six-cell email code field with paste support, an unread filter, labeled navigation, conversation timestamps, and a profile sheet. Theme selection is stored on the device.
- The chat interface shows date separators and delivery/read status. Reply, edit, delete, reactions, files and voice recording remain available through labeled controls.
- TypeScript, the Android Expo bundle, the project structure checks and the API/Web production builds passed. At 320 px and 390 px, the browser preview exercised OTP resend and paste, unread filtering, people search, reply/send, profile editing and dark mode. It used simulated native modules and API responses. A physical Android device test remains pending.
- The [Android APK workflow](https://github.com/JumayevJ/Uzbekgram/actions/runs/50776949700) passed for `1ccf525`. GitHub uploaded [Uzbekgram-Android 0.5.0](https://github.com/JumayevJ/Uzbekgram/actions/runs/50776949700/artifacts/17427439657), with the preconfigured Render HTTPS origin. The Actions artifact is retained for 14 days.

## Email sign-in and Android interface

- The hosted registration and login screens use one email and six-digit-code flow. A verified new email creates an account. A verified existing email keeps the same user ID and chat history, and the first verified login revokes older sessions. Email-only mode disables invite, password, and Google sign-in routes.
- Android now exposes conversation search, profile editing, replies, owner-only edit/delete, reactions, and labeled file and voice controls. The inbox explains how to start a conversation and shows unread counts. No new push provider was enabled.
- Verified API and web builds, seven isolated PostgreSQL migrations, structure checks, real API/Socket.IO messaging and media, existing Google regression, and email-code verification using a simulated Brevo response. Desktop and mobile Chromium tests and Android TypeScript checks passed. The [main CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/50772209534) and [container verification](https://github.com/JumayevJ/Uzbekgram/actions/runs/50772209519) passed.
- The [Android APK workflow](https://github.com/JumayevJ/Uzbekgram/actions/runs/50772209399) passed for the deployed commit `b1f15c4`. GitHub uploaded [Uzbekgram-Android](https://github.com/JumayevJ/Uzbekgram/actions/runs/50772209399/artifacts/17426181997), and the build verified the Render HTTPS origin inside the APK. The Actions artifact is retained for 14 days.
- Brevo Free was confirmed in its dashboard. A scoped transactional API key and verified sender were configured on the existing Render Free service. The [Render deployment](https://dashboard.render.com/web/srv-dck1g9ugekts739lrcc0/deploys/dep-dckf902vcj2c73b72rhg) for `b1f15c4` succeeded and applied the additive `20261222_email_otp` migration to Neon. No database reset or seed was run.
- Hosted checks passed. `/api/ready` returned `{"ok":true}`, the sign-in page showed the email form, and legacy Android password login returned 403. The hosted Android OTP request returned 201 and delivered a real six-digit code to Gmail's inbox. The live check covered delivery. Code verification and session issuance were exercised on the isolated database. Android installation on a physical device remains unverified.

## Mobile branding

- Added the Uzbekgram chat mark to the mobile sign-in and registration screens and the Expo app icon. Android uses separate adaptive and themed layers from `mobile/assets`.
- Android type checking, Expo prebuild, launcher resources, and the Android JS export with the logo asset passed locally.
- GitHub CI passed and the APK workflow uploaded the [branded Android APK](https://github.com/JumayevJ/Uzbekgram/actions/runs/50760328223/artifacts/17420302603).

## Google authentication and Android HTTPS

- Web and Android login/registration can use Google OAuth. Password sign-in remains available. Existing users link Google from their signed-in web profile, and new Google accounts still require the beta invite. The Prisma migration adds the Google identity and temporary OAuth tables.
- Android preloads the beta HTTPS origin, accepts pasted login/register URLs, and exposes a reset to the default server. A delayed Render response gets a connection message in Uzbek.
- API/Web builds, Android type check and Expo export, structure checks, both existing live integration tests, and Google route/account/Android exchange integration passed locally. The Google integration test uses a simulated upstream identity exchange and a real isolated PostgreSQL schema. Google Cloud requires the account owner to enable two-step verification before a live OAuth client can be set up. Live Google user login is pending.
- Render deployed `f8cdafb`; Neon reports the Google migration applied. The hosted login and registration pages return HTTPS successfully and the Google endpoint reports that credentials are not configured. GitHub [CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/50757388238) and [container verification](https://github.com/JumayevJ/Uzbekgram/actions/runs/50757388152) passed. The Android workflow uploaded the [updated APK artifact](https://github.com/JumayevJ/Uzbekgram/actions/runs/50757388160/artifacts/17419403880) after a successful retry of the Maven rate-limit failure.

## Hosted Render + Neon beta

- The existing Render Free service is live at [uzbekgram-beta.onrender.com](https://uzbekgram-beta.onrender.com). The [Render deploy](https://dashboard.render.com/web/srv-dck1g9ugekts739lrcc0/deploys/dep-dckdlgt9el5s73ccs2jg) for `d2487aa` succeeded. Render holds the pooled app URL, the direct migration URL and the registration invite secret. Expo push remains disabled.
- Neon PostgreSQL 16.16 reports all five Prisma migrations applied with no rollbacks. Subsequent service startup reported no pending migrations. No migration file changed.
- The initial deployment stopped before startup because `DATABASE_URL` was missing. After configuring it, the next deployment applied the migrations but could not execute Caddy. The container now installs Caddy without the inherited privileged port capability and keeps the non-root runtime user.
- Hosted HTTPS smoke checks passed for `/api/ready`, `/login`, and unauthenticated HTTP and Socket.IO rejection. Authenticated real-time message delivery, persistence, isolation and native bearer/media handling passed using a separate local PostgreSQL test cluster. The [container CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/50754906269) also passed with the same Docker image, capabilities dropped, and a separate database. No test accounts or messages were written to the hosted database.
- Android TypeScript and Expo export passed. The [Android APK build](https://github.com/JumayevJ/Uzbekgram/actions/runs/50754641992) checked that the final APK bundle contains the Render origin and uploaded [Uzbekgram-Android](https://github.com/JumayevJ/Uzbekgram/actions/runs/50754641992/artifacts/17417458728). The Actions artifact is retained for 14 days. Physical device installation and push delivery remain unverified.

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
- Android and iOS JS bundles and mobile TypeScript checks passed; real native devices and iOS signing not verified. Android APK workflow succeeded; artifact available (run 50643306778, artifact 17373432063). GitHub standard CI also passed for milestone 4.
- API and Web production builds passed, all five additive/initial migrations applied, 3 structure checks and 2 real API/socket tests passed, desktop/mobile Chromium regression passed. Native bearer auth, unauthorized media access, invalid signatures, real binary persistence/download and push token registration tested.
- No public API deployment; requires configured HTTPS server. Native mobile app not yet tested on physical devices.

## Milestone 5 — hosted closed beta preparation
- Added a single-origin Docker deployment with a Caddy reverse proxy for Next.js, API and Socket.IO, internal loopback listeners, startup migration and HTTPS/invite preflight.
- Added Render Free Blueprint and Neon database instructions. No third-party credentials are committed and automatic deployment is disabled.
- Optional server-side beta invite check for both registration endpoints; mandatory when running the deployment entrypoint. Web and mobile registration UI accepts invitation codes.
- Database readiness endpoint and dedicated container CI with web-cookie/native bearer messaging.
- Existing APK v0.4 artifact verified; updated invite-capable Android build will be triggered on push.
- API/web build, three structure checks and native TypeScript passed. Local closed-beta test passed (invite denial, secure cookie, native-to-web persistent messaging), all five migrations applied; both API/socket tests and Chromium regression passed. Docker container CI passed (run 50644311646) including full container build, fresh PostgreSQL migration and proxy-based secure-cookie/native messaging. Actual Render deployment pending.
- Neon Free project `uzbekgram-beta` provisioned in Frankfurt, PostgreSQL 16.16, empty `uzbekgram` database; read-only connectivity verified. Render account connection required; no hosted web service provisioned yet. Migrations will apply via the deployment entrypoint.

## Repository status
- GitHub target: JumayevJ/Uzbekgram. Verified v0.2 main commit: 8d642ae131e0845f69b9a0b8cc5bf9a3ed6e2081. Verified v0.3 main commit: 7f1a8aa8afab60a0d4d0139c205e14ca72547cf1. Verified v0.4 main commit: 73d6cadf441b574355542d149cee39067779fea4. Verified v0.5 main commit: de4aa03a27e3c7b31d31374a627beefdff2bb9b2. Region/pooling follow-up prepared.

## Limitations
- Docker engine unavailable in this workspace; used local temporary PostgreSQL instead, so Docker Compose itself remains untested.
- The hosted service is for the invitation-only beta. The app has no E2EE, distributed socket adapter or production-scale abuse controls.
- Groups, channels, forwarding, saved messages and indexed full-text search not yet implemented. Search results are capped at 50; no jump-to-message or search pagination. Reactions support six emojis and one per user per message.

## Next tasks
1. Verify Docker Compose and CI on GitHub, including database restart persistence.
2. Add forwarding, saved messages and pinned messages with permission tests.
3. Verify Android APK and physical device, configure push credentials and HTTPS API; move media to private object storage before production. Then groups and channels.
