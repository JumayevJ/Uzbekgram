# Uzbekgram — closed beta progress

## Web interfeysi va navigatsiya

- Suhbatlar paneli, kirish oynasi, profil oynalari va bo‘sh holatning uslubi yangilandi. Qor tugmasi menyuga ko‘chirildi.
- Ctrl/⌘+K qidiruvi, suhbat sarlavhasidan profilga o‘tish va ommaviy guruh/kanalga qo‘shilishdan oldin ko‘rib chiqish oynasi qo‘shildi.
- Production web build va Chromium’da 320/390/768/1440 px, yorug‘ hamda qorong‘i mavzudagi GUI sinovlari o‘tdi. Sinovlar API javoblarini simulyatsiya qildi.

## Faollik, rozilik va guruh/kanal identifikatorlari

- Oxirgi faollik kirishda, ulanishda, uzilishda va har 60 soniyada saqlanadi. Profil egasi uni boshqalarga ko‘rsatishni tanlaydi. Standart holat yopiq. Admin panelda saqlangan vaqt ko‘rinadi.
- Guruh va kanal takliflari qabul qilinmaguncha a’zolik yaratilmadi. Egalar ko‘rinishni o‘zgartirishi, ommaviy username belgilashi va taklif yuborishi mumkin.
- Foydalanuvchi, guruh va kanal username’lari umumiy reyestrda band qilinadi. Nom o‘zgarsa ham eski nom qayta berilmaydi. Migratsiya oldingi barcha tarixni tiklay olmaydi, mavjud nomlarni ro‘yxatga oladi.
- API va web production build, beshta tuzilma/faollik testi, izolyatsiyalangan PostgreSQL’da migratsiyalar va rozilik testi o‘tdi. Chromium’da 320/390/768/1440 px, yorug‘ va qorong‘i mavzular sinov API bilan tekshirildi.

## Egasi admin paneli, profil sahifasi va qish mavzusi — 2026-12-24

- Faqat serverdagi `jumayevdev@gmail.com` egasi uchun `/admin` va `AuthGuard` ustidagi owner guard qo‘shildi. `UZBEKGRAM_OWNER_EMAIL` bilan egani deploymentda almashtirish mumkin. Admin foydalanuvchilarni qidiradi, ism/username’ni tahrirlaydi, akkauntni yumshoq yopadi va sahifalangan suhbat tarixini o‘qiydi.
- Admin band username’ni egasiga berishni tanlasa, UI oldindan tasdiq so‘raydi; avvalgi egaga yangi noyob username beriladi. Akkaunt yopilganda shaxsiy profil/email anonim qilinadi, sessiyalar bekor qilinadi, push qurilmalari olib tashlanadi, xabarlar saqlanadi.
- Admin panelga kirish, foydalanuvchi/suhbatlar ro‘yxati, profil va username o‘zgarishi, akkaunt yopish, username transferi hamda xabar tarixi sahifalarini ochish auditga yoziladi. Audit xabar matni, session tokeni yoki parolni saqlamaydi. Admin xabar javoblari va fayl metama’lumotini ko‘radi, fayl baytlarini emas.
- Qidiruv natijasi endi alohida username profiliga olib boradi; profil ichidagi tugma private chat ochib, `/chat` sahifasida suhbatni tanlaydi. Qor tugmasi holatini localStorage’da saqlaydi. Kirish va chat menyusida xabarlar maxfiyligi ochiq tushuntiriladi.
- Web’da guruh yaratish (a’zolarni qidirib tanlash), ochiq kanal yaratish/kuzatish, guruh xabarlari va kanal egasining postlash huquqi qo‘shildi. Shaxsiy chatlar `DIRECT` turida qoladi. `20261224_community_spaces` migratsiyasi mavjud jadvallarga suhbat turi, nom, tavsif, egasi va a’zo roli ustunlarini qo‘shadi.
- O‘tgan tekshiruvlar: Prisma schema validation (dummy URL, DB ulanmagan), API/web production build, 3 structure testi va GUI regression 320/390/768/1440px light/dark’da o‘tdi (skrinshot yo‘q). GUI fixture guruh yaratish va kanal yaratish oynalarini ham 390px light’da bosib o‘tdi; real API membership/post ruxsatlarini tekshirmadi. Migrations `20261224_admin_controls` va `20261224_community_spaces` hali Neon/Render’ga qo‘llanmagan; admin, community yozish va username transferi real DB’da tekshirilmagan.
- GitHub `main`, `email-code-mobile-ui`, `web-gui-refresh` branchlari va `android-v0.5.2` teg egasining GitHub no-reply email’i bilan force-with-lease orqali yangilandi. Branch commit author/committer’lari “Javohir Jumayev” bo‘ldi; fayl tarkibi, commit xabarlari va teg ko‘rsatgan fayllar saqlandi. `main`ga admin/community o‘zgarishlari yuborildi.
- Render blueprint’da `autoDeployTrigger: off`. Render deploy va Neon production migration hali bajarilmadi; admin/community backend flow’lari izolyatsiyalangan Postgres’da tekshirilishi kerak.

## Username editing — 2026-12-24

- Added profile username editing with `@` prefix, debounced exact availability feedback, clear empty/taken states, and a disabled Save button while checking. New and changed usernames accept 5–24 Latin letters, digits or underscores, normalize to lowercase, and use the existing database unique constraint as the final guard. A conflict returns HTTP 409 with a clear Uzbek message. Profile writes have an authenticated per-account in-memory limit.
- Existing 3–4 character usernames are preserved and may be saved unchanged with other profile fields; an account must choose at least five characters when changing to a new username. Manual registration validation also requires 5 characters.
- API and web production builds and web TypeScript checking passed. Render deploy `dep-dcm36vegekts73f78etg` for `a1c4400` remains live; this newer change is pending deployment. No database migration or production record changes were needed. End-to-end tests were not recorded as passed for this change.
- Attachment UI remains unchanged; a separate storage quota decision is needed before enabling additional file types.

## Web design refinement — 2026-12-23

- Replaced layered messenger CSS overrides with shared warm-light/forest-dark tokens across login, chat, menus and profile. Theme is applied before paint and storage failures are tolerated. Removed the external font request. Web only; no API, schema or Android changes.
- Three priorities addressed: inconsistent styling/theme coverage; oversized persistent message actions and non-growing composer; incoming messages forcing history readers to the bottom. Actions now use a keyboard/touch disclosure, composer grows to 160 px, and scrolling preserves the reader's position with a jump-to-latest control.
- Added menu Escape/focus handling, consistent 44 px action targets, clearer connection/empty states and an initial login readiness guard preventing native form submission before hydration.
- Passed locally: web TypeScript, web/API production builds, three structure checks, eight GUI combinations (320/390/768/1440 px, light/dark) and isolated socket fixture flow (OTP → search → send → reply → profile), including scroll preservation, textarea growth and menu focus. Screenshots disabled at the user's request. Dependencies reused from the identical lockfile's existing local installation after a slow npm download.
- [Main CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/51430309550) and [container CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/51430309687) passed, including real isolated PostgreSQL/API/Socket.IO/browser regression and the new GUI fixtures.
- [Render deploy](https://dashboard.render.com/web/srv-dck1g9ugekts739lrcc0/deploys/dep-dcm2tj8473hc73bkfe90) is live for `6e2a84b8c4de7a137193ce4f71b7318109dcf29f`. Hosted smoke passed at 320/390/1440 px: login/register, theme toggle and persistence after reload, keyboard focus/short-screen reachability, API readiness, unauthorized API rejection and protected-chat redirect. No screenshots or production data writes. Startup found seven migrations and none pending; no errors in the post-live log query.
- Core text/muted/accent token contrasts against page/sidebar/surface/field/message backgrounds passed 4.5:1 (minimum light 4.65:1, dark 4.93:1). This is not a complete accessibility certification.

## Real hosted email and chat verification — 2026-12-23

- Tested the deployed HTTPS site with two independent headless Chromium sessions on Windows (1440 and 390 px). The user explicitly authorized the primary Gmail address, its `+uzbekgram-test` alias and two production test messages.
- Both real Brevo email requests returned 201. Gmail connector search did not expose the fresh mail; the user confirmed inbox delivery and supplied the two codes. Both code submissions returned 201 and `/api/auth/me` confirmed two distinct signed-in users. Codes and session values were not saved to repository files.
- User search and opening a direct conversation passed. Exactly two labeled test messages were sent through the UI: one message and its reply. Both appeared in the other session without reloading; WebSocket frame observation confirmed live traffic. API history confirmed both records, reply linkage, delivered/read receipts and no duplicate test messages.
- Both sessions and both messages survived page reload. Desktop/mobile chat had no horizontal overflow or page runtime errors. Session cookies were HttpOnly, Secure and SameSite=Lax. Toggling the second context offline/online established another WebSocket connection.
- No application defect was observed, so no code change or Render redeployment was needed. Removed two stray merge-marker lines from this document. The approved test conversation/messages remain; no reset, deletion or unrelated profile changes were performed. Final logout verification was not completed because the browser automation runtime lost its in-memory handles.

## Web GUI refresh

### Suhbat qulayligi va xatolar — 2026-12-24

- Web’da yuborish xatosidan keyin ayni xabar identifikatori bilan qayta urinish qo‘shildi. Suhbatlar orasida qoralama va javob konteksti saqlanadi. Telefon klaviaturasidagi Enter yangi qator kiritadi.
- Kanal bo‘limida ham odam va ochiq guruhlarni qidirish ishlaydi. Qidiruv boshlanishida eski natijalar tozalanadi.
- Suhbat foni, tanlangan suhbat, sana belgilari va yuborish tugmasi yangilandi. Harakatni kamaytirish tizim sozlamasi hisobga olinadi.
- Qor boshqaruvi umumiy holatga o‘tkazildi. Menyu qor holatini o‘zgartirmaydi. Qor tugmasi suhbatlar sarlavhasida ko‘rinadi, tanlov brauzerda saqlanadi. Yoqilganda pastda qor asta yig‘ilib, keyin eriydi; o‘chirilganda qatlam olib tashlanadi.
- Chromium’da menyuni ochish/yopish, qor tugmasi, sahifani yangilash va o‘chirish holatlari tekshirildi. Qor animatsiyasining to‘liq 90 soniyalik sikli vizual tekshirilmadi.
- Web TypeScript va production build, 3 ta structure testi, sakkizta Chromium o‘lcham/mavzu sinovi hamda lokal Socket.IO protokol simulyatsiyasi o‘tdi. Qayta yuborish identifikatori va qoralama qayta ochilishi tekshirildi. Sinovlar HTTP va socket fixture’larida bajarildi; production bazaga yozilmadi.

- Web-only changes: shared green Uzbekgram branding, readable conversation/message typography, larger controls, unread filter and search entry points. Native Android code and API contracts are unchanged.
- Profile uses a native modal dialog with keyboard focus containment, Escape dismissal and scrolling on short screens. Fixed saved light theme being overwritten during initial rendering.
- Passed: web TypeScript/production build, API production build, 3 structure tests, and six Chromium GUI configurations (320, 390, 1440 px; light/dark). Scenarios: invalid email code, unread filtering, people search, profile save, short-screen dialog/Escape, reply context, offline-send protection and no horizontal overflow/runtime errors.
- GUI tests use isolated HTTP fixtures; live email/socket/database integration was not rerun for this UI-only change. `node tests/web-gui.mjs` with the web server running; set CHROMIUM_PATH and UZBEKGRAM_WEB_URL as needed.
- Render deployment completed on 2026-12-23: [deploy dep-dclqp761egvs73cvdlv0](https://dashboard.render.com/web/srv-dck1g9ugekts739lrcc0/deploys/dep-dclqp761egvs73cvdlv0) is live for `daa1e0ba9ed63f72ed8b7ee34e1cded7921b32db` on `main`. This is the web-only cherry-pick of `edab658`; web/API/deployment source matches the tested GUI branch. No mobile changes were merged in this deployment.
- Live read-only Chromium checks passed at 320/390/1440 px: HTTPS readiness, logo loading, login/register layout, keyboard focus, button reachability at 400 px height, unauthenticated API rejection and protected-chat redirect. No overflow or browser runtime errors. [Before/after screenshots](docs/web-gui/hosted/README.md).
- All six GUI configurations were also rerun against the deployed web assets with intercepted HTTP fixtures: OTP errors, filtering/search, profile save/Escape, reply context and offline-send protection passed. These are UI checks, not authenticated production messaging.
- [Main CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/51317964397) and [container CI](https://github.com/JumayevJ/Uzbekgram/actions/runs/51317964360) passed for the deployed commit, including isolated PostgreSQL/API/Socket.IO/browser checks. Render startup reported seven migrations and no pending migration; post-live error log query returned no errors. No production test accounts/messages, secret changes, schema changes or reset were performed. Live authenticated email and messaging were not repeated in this deployment.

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
# Web interfeysi yangilanishi

- Umumiy yashil ranglar, shaffof yuzalar, yorug‘ va qorong‘i mavzu, chat va kirish sahifalari uslubi yangilandi.
- Admin panelga ommaviy maxfiylik sahifasi uchun qo‘shimcha matn muharriri qo‘shildi. Asosiy maxfiylik ma’lumoti saqlanadi. Yangi jadval uchun alohida migratsiya yaratildi.
- API va web production build, web TypeScript va uchta tuzilma testi muvaffaqiyatli o‘tdi. Web build Windows’dagi bog‘langan `node_modules` sabab webpack orqali bajarildi.
- Chromium’da 320, 390, 768 va 1440 px kengliklarda ikki mavzuda kirish, qidiruv, filtr, profil va javob berish oqimlari sinov ma’lumotlari bilan tekshirildi. Maxfiylik muharririda ko‘rish, saqlash va ommaviy sahifada chiqish ham sinov API bilan tekshirildi. Haqiqiy baza migratsiyasi va Render deploy’i bajarilmadi.

## Sichqoncha bilan qorni tozalash

- Pastdagi qor ustidan sichqoncha o‘tganda iz tozalanadi va yangi qor bilan asta to‘ladi. Effekt tugmalarni to‘smaydi, qor o‘chirilganda tinglovchilar va taymerlar tozalanadi.
- Web production build/TypeScript va lokal Chromium’da tozalash, qayta to‘lish, forma bilan ishlash va qor o‘chirilishi tekshirildi.

- Qorni tozalash hududida belkurak kursori qo‘shildi; hududdan chiqilganda va effekt o‘chganda odatiy kursor qaytadi. Web build va Chromium kursor tekshiruvi o‘tdi.

## Admin panel yangilanishi

- Umumiy statistika, hisob holati va saralash filtrlari, amal turi bo‘yicha sahifalangan audit qo‘shildi. Qidiruvdagi eski javoblar bekor qilinadi.
- API va web build hamda Chromium’da admin interfeysi sinovi o‘tdi. Brauzer sinovi API simulyatsiyasida bajarildi. Haqiqiy PostgreSQL orqali yangi endpointlar tekshirilmagan.
