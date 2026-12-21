# Uzbekgram closed beta — Render + Neon

## Email-code rollout

The web and Android builds use a six-digit email code for sign-in and registration. To configure a new environment, verify a Brevo sender and add `BREVO_API_KEY`, `BREVO_FROM_EMAIL` and `EMAIL_OTP_SECRET` in Render. Restrict the Brevo key to the Transactional email resource. Generate the OTP secret locally with `openssl rand -hex 32` and keep it in Render. Brevo accepts OTP delivery requests over HTTPS on the Free plan. The optional `EMAIL_OTP_DAILY_LIMIT` defaults to 100 messages. Codes expire in five minutes. The API enforces resend and attempt limits.

Once those settings are in place, set `EMAIL_OTP_ONLY=1` and deploy the matching code. In this mode the startup script does not require a beta invite, and the legacy password, Google and invitation endpoints cannot issue sessions. Confirm actual delivery to a test inbox and verify the code on the site before releasing the matching APK. A user who verifies the email already on an account keeps the same profile and chat history. First-time email verification revokes that account's previous sessions, including active sockets. An older Android build must be updated before it can sign in again.

See [Brevo sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email) and [transactional email API](https://developers.brevo.com/reference/send-transac-email).

## Render and Neon configuration

This deployment is for trusted test accounts only. It is not a production release. Do not publish credentials, invite codes, real personal messages or third-party media in this beta.

The existing Free service is [uzbekgram-beta.onrender.com](https://uzbekgram-beta.onrender.com). Manage its secrets under **Environment** in the [Render dashboard](https://dashboard.render.com/web/srv-dck1g9ugekts739lrcc0). The setup below also documents how the service and database are linked.

## 1. Provision a free PostgreSQL database

The dedicated Neon project `uzbekgram-beta` has been created on the **Free** plan in Frankfurt (PostgreSQL 16, branch `beta`, database `uzbekgram`). Use an empty project for Uzbekgram beta; never point the migration step at a database containing unrelated production data. In connection details copy both the pooled app URL and the direct (not pooled) migration PostgreSQL URL with TLS enabled (`sslmode=require` or stronger). The actual URL is secret; store it only in your Render environment, never in Git, screenshots, logs, or the APK.

## 2. Render Blueprint

In [Render](https://dashboard.render.com/), connect the GitHub repo `JumayevJ/Uzbekgram`, select **New → Blueprint**, choose the `main` branch (Frankfurt region). The root `render.yaml` requests a single free Docker web service. Review the plan before creating; do not enable paid resources.

Supply these environment secrets during Blueprint creation:

- `DATABASE_URL`: secret Neon pooled PostgreSQL connection string for application traffic.
- `DATABASE_URL_UNPOOLED`: secret direct PostgreSQL connection string for Prisma migrations.
- `BETA_INVITE_CODE`: required for legacy deployments. Email-only deployments use the Brevo and OTP settings above.
- `EXPO_PUSH_ENABLED`: defaults to `false`. No push provider sends during the beta.

The startup script requires HTTPS, the DB connection string, and the settings for the chosen authentication mode. It uses Render's external URL, runs the versioned Prisma migrations and starts the API, web and Caddy proxy. Deployments are started manually.

## 3. Verify

After the service reports healthy, its URL is the **one URL** for web, API, and mobile:

- Open the Render service URL in a browser, then `/api/ready` (returns `{"ok":true}` when the database check succeeds).
- Request a six-digit code for an authorized test inbox and confirm that the email arrives.
- Install the Android APK from [GitHub Actions](https://github.com/JumayevJ/Uzbekgram/actions/workflows/mobile.yml). The email-code APK preloads the Render HTTPS origin. Use a verified email to sign in.
- Send messages between two different devices. Check replies, reactions, restart persistence, media download authorization and logout.

## Design and limits

Caddy routes REST and Socket.IO to the internal Nest process and other routes to the Next server. Both bind only loopback. Web builds use relative API URLs; native clients use exactly the same HTTPS origin. This avoids cross-origin cookie problems and preserves WebSocket support. Render handles HTTPS termination. PostgreSQL remains external to the ephemeral service filesystem.

Free plans have quotas, cold starts and service restarts. Do not use this closed beta for production or sensitive messages. See [Render free service limits](https://render.com/docs/free) and [Neon plans](https://neon.com/docs/introduction/plans). Render free PostgreSQL expires, so this blueprint deliberately does not create a Render database. Monitor Neon limits and back up test data before changing infrastructure.

Docker runtime CI builds the deployment container and runs an isolated PostgreSQL scenario covering beta invitations, secure cookies and WebSocket messaging. Hosted HTTPS readiness and WebSocket authentication rejection were verified. The live beta database is not used for automated message tests.

## Previous Google sign-in configuration

In Google Auth Platform, configure the beta audience and create a **Web application** OAuth client. Add `https://uzbekgram-beta.onrender.com/api/auth/google/callback` as its exact authorized redirect URI. While the app is in Google's testing mode, add the beta participants to the allowed audience where required. The app requests `openid`, `email` and `profile`.

In the existing Render service, store `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as private environment values, then deploy. Leave `GOOGLE_CALLBACK_ORIGIN` unset on the single-origin Render service. The Android APK uses the same server-side Google client and opens the system browser. It does not store the client secret. New accounts still require a beta invitation. Users with an existing password account can sign in and choose **Google hisobini ulash** in their web profile to keep their account and conversations.
