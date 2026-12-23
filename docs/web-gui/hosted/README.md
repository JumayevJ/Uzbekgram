# Render GUI deployment evidence

Captured from the real HTTPS site on 2026-12-23 using headless Chromium on Windows. Before: deployed `b1f15c4`. After: deployed `daa1e0b`. Images show only the public login page, with no fixtures or authenticated user data.

[Live site](https://uzbekgram-beta.onrender.com) · [Render deployment](https://dashboard.render.com/web/srv-dck1g9ugekts739lrcc0/deploys/dep-dclqp761egvs73cvdlv0)

| Viewport | Before | After |
| --- | --- | --- |
| Desktop, 1440 × 900 | [Before](before-desktop.png) | [After](after-desktop.png) |
| Mobile, 390 × 900 | [Before](before-mobile.png) | [After](after-mobile.png) |

The after images retain the visible keyboard-focus outline from the smoke test. The 320 px viewport also passed; its generated screenshot is in ignored `web-evidence/hosted/`.

Read-only smoke command, after installing dependencies and Chromium:

```sh
UZBEKGRAM_HOSTED_URL=https://uzbekgram-beta.onrender.com node tests/hosted-web-smoke.mjs
```

Set `CHROMIUM_PATH` to an existing Chromium executable when needed. This check verifies readiness, auth rejection, protected-chat redirect, live login/register assets, keyboard focus and short-screen scrolling. It sends no OTP and makes no authenticated writes. It does not verify a real signed-in conversation.
