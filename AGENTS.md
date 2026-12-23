# Uzbekgram continuation instructions

- Read `PROGRESS.md`, `ARCHITECTURE.md`, `README.md`, and `SECURITY.md` first.
- Preserve all existing data and verified working functionality.
- Do **not** replace the actual PostgreSQL and Socket.IO implementations with mock data.
- Complete and test the private messaging MVP before attempting media, groups, channels or calls.
- Use Node.js 22, npm workspaces, Next.js, NestJS, Prisma + PostgreSQL and Socket.IO as already selected.
- Validate all protected actions on the backend; never trust client-supplied sender IDs.
- Run `npm run check:structure`; run real builds, Prisma migrations, and `npm run check:live` where Node packages and Docker are available.
- Do not claim tests passed without executing them. Document blockers accurately in `PROGRESS.md`.
- Never destroy existing volumes or deploy to paid infrastructure without approval.
- Never commit secrets. Keep changes focused and minimize needless rewrites.
