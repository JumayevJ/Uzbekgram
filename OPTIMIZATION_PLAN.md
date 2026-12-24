# Uzbekgram optimization plan

## Keyingi ustuvorlik — admin migration va live rollout

- Lokalda owner-only admin panel, moderation audit, username claim/transfer, akkauntni yumshoq yopish, public profilga yo‘naltirilgan qidiruv, qish tugmasi, privacy disclosure, guruhlar va public kanallar implement qilindi. API/web build, schema validation, structure tests va fixture GUI regression o‘tdi; backend integration va production migration hali bajarilmadi.
- Keyingi: alohida PostgreSQL test bazasida ikkala additive migrationni qo‘llab, owner/non-owner, audit, username transfer, soft-delete, group membership, channel subscription va kanal posting huquqini tekshirish. Browser regression’ga snow persistence, public profile/direct chat va non-owner admin denial’ni qo‘shish.
- GitHub `main` va mavjud feature branchlari egasining author/committer nomi bilan yangilandi. Izolyatsiyalangan PostgreSQL tekshiruvidan keyin Render’dagi `autoDeployTrigger: off` servisga migration hamda kodni qo‘lda deploy qilish kerak. Mavjud migrationlarga tegmaslik va production Neon’da reset/seed qilmaslik.
- Audit jadvali hozircha muddatsiz o‘sadi; keyin retention/export siyosatini belgilash kerak. Admin rate-limit va audit indekslarini real trafikda kuzatish kerak.

## Web next steps

- Completed locally: profile username editing with debounced availability feedback, 5-character minimum for new/manual registrations, lowercase normalization, conflict response and per-user profile-write throttling. API/web production builds and web TypeScript checking passed; Render deployment of this revision is pending. Authenticated browser/database verification remains pending.
- Next: pick and configure bounded object storage with an explicit free-tier quota before adding broader chat file uploads. The existing chat attachment endpoint supports only signed image/audio/video formats and stores bytes in PostgreSQL.

- Completed: design refinement `6e2a84b` passed eight GUI configurations, local socket fixture and GitHub real-DB/container CI; Render rollout and live public-page smoke passed.
- Next: broader assistive-technology and contrast audit, including physical mobile keyboard behavior.
- Completed: web refresh deployed to Render (`daa1e0b`), public mobile/desktop smoke checks and isolated CI passed on 2026-12-23.
- Completed (2026-12-23): real hosted email-to-chat flow with two authorized accounts; live two-way delivery, reply/read receipts, persistence and session reload passed. Two explicitly approved test messages remain in the database.
- Next verification: final logout/revocation check in an authorized browser session; the last run lost automation handles before this check.
- Extend keyboard/screen-reader checks to conversation menus and message actions.

- Qorni sichqoncha bilan tozalash bajarildi. Hisoblash kadrga bir marta cheklangan, SVG segmentlari soni qat’iy. Haqiqiy telefon touch sinovi keyingi tekshiruvda.
