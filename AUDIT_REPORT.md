# Uzbekgram web audit

## Admin panel va yangi navigatsiya — 2026-12-24

- API/web production build, dummy `DATABASE_URL` bilan Prisma schema validation va 3 structure testi o‘tdi. GUI regression 320/390/768/1440 px light/dark’da o‘tdi; fixture 390px light’da group/channel create dialog/button flow’ni ham tekshirdi, admin va real backend authorization’ni emas. Test bazasida integration run qilinmadi. `scripts/integration.ts` ushbu checkout’da yo‘q; live suite faqat `UZBEKGRAM_LIVE_TEST=1` va ishga tayyor API bilan ishlaydi.
- Owner access serverda sessiyadagi DB email bilan tekshiriladi. Admin endpointlari API guard’dan keyin owner guard qo‘llaydi. Har bir sahifalangan admin message-history so‘rovi, profil/username o‘zgarishi va akkaunt yopilishi audit yozadi. Auditda matn, token, hash yoki xat bayti yo‘q.
- Akkauntni yopish additive `deletedAt` orqali amalga oshadi: session va push device’lar bekor/olib tashlanadi, email va profil anonim qilinadi, xabarlar/membership’lar saqlanadi. Sign-in, session resolve, qidiruv va direct-chat oqimlari yopilgan akkauntni faol deb qabul qilmaydi.
- Admin user ro‘yxatida email ko‘rinadi; admin xabar endpointi private text va reply matnini beradi, attachment faqat mime/hajm metama’lumotini beradi. Bu xizmatda end-to-end shifrlash yo‘q. Login va chat menyusidan privacy sahifasiga kiriladi.
- Migration hali Neon’da qo‘llanmagan va Render deploy amalga oshmagan. Shuning uchun production API’da admin ruxsatini, data migrationni, real username transfer/deletion’ni yoki chat tarixini tekshirdik deb bo‘lmaydi. GitHub’dagi `main`, `email-code-mobile-ui`, `web-gui-refresh` branchlari va `android-v0.5.2` teg egasining identity’si bilan qayta yozilib yangilandi.
- Guruh/kanal schema migrationi mavjud `pairKey` qiymatlarini saqlab, faqat `pairKey`’ni nullable qiladi; eski suhbatlar default `DIRECT` qoladi. Guruh/kanal yaratish, kuzatish va kanal posting huquqi kodda bor, ammo PostgreSQL va browser-flow’da end-to-end tekshirilmadi.

## Username editing — 2026-12-24

Username editing now checks the exact normalized candidate after a short debounce and gives available/taken/invalid status in the profile form. New and changed names require 5–24 ASCII Latin letters, digits or underscores; the unique database constraint remains authoritative. Existing 3–4 character names remain editable only as an unchanged value, so other profile edits continue to work. Manual registration now has the same 5-character minimum. API and web production builds and web TypeScript checking passed. This revision has not been deployed or exercised in an authenticated browser/database flow; no hosted data or schema was modified.

## Design refinement verification — 2026-12-23

Eight local Chromium viewport/theme configurations and a deterministic Socket.IO protocol fixture passed. The interaction test checks scroll position after an incoming event, multiline composer growth, actual send acknowledgement/reply linkage, menu Escape focus and profile save. TypeScript, API/web builds and three structure tests passed. Initial cold-page test revealed a pre-hydration native submit; disabling email submission until client readiness fixed it. Screenshot work stopped per user direction. Full WCAG certification and physical-device keyboards were not tested.

GitHub runs 51430309550 and 51430309687 passed with isolated PostgreSQL, real API/socket/browser tests and container startup. Render deploy `dep-dcm2tj8473hc73bkfe90` for `6e2a84b` became live at 20:29:41 UTC. Real hosted smoke passed at 320/390/1440 px including theme persistence, readiness and unauthorized access rejection. One internal readiness probe received 502 while the new instance's API was still starting, before traffic switched; the subsequent post-live error query was empty. Seven existing migrations were found with none pending. No secrets, schema, Android source or production records changed.

Core semantic text contrast was checked numerically against six surface tokens: minimum 4.65:1 light, 4.93:1 dark. Full assistive-technology behavior and real authenticated production email/chat were not rerun for this refinement.

## Real authenticated hosted check — 2026-12-23

Passed on the live Render site using two independent Chromium browser contexts, real Brevo delivery and user-supplied inbox codes. Both OTP requests and verifications returned 201; authenticated `/api/auth/me` calls identified distinct users. No provider, API or socket mocks were used in this run.

UI search, direct conversation creation, two-way real-time delivery without reload, reply linkage, delivered/read receipts, persistence after reload and session persistence passed. WebSocket frame counters confirmed traffic containing the test marker on both clients; only counts were printed. Both viewports (1440/390 px) had no horizontal overflow or JavaScript page errors. Cookies had HttpOnly/Secure/SameSite=Lax attributes. Offline/online toggling created a new WebSocket connection.

The user authorized two labeled test messages and the email alias account; these records remain in the hosted database. Existing records were preserved. No application fix/redeploy was necessary. Final logout could not be verified after the automation runtime lost its handles. This run does not establish physical-device behavior, load capacity or multi-server reliability. No OTP/session values or private account identifiers are included in this report.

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

## Sichqoncha bilan qorni tozalash

- Pastdagi qor ustidan sichqoncha o‘tganda iz tozalanadi va yangi qor bilan asta to‘ladi. Effekt tugmalarni to‘smaydi, qor o‘chirilganda tinglovchilar va taymerlar tozalanadi.
- Web production build/TypeScript va lokal Chromium’da tozalash, qayta to‘lish, forma bilan ishlash va qor o‘chirilishi tekshirildi.

- Yangi admin statistika va filtrlar uchun build va Chromium interfeys sinovi o‘tdi. PostgreSQL bilan yangi endpointlar hali tekshirilmagan.
