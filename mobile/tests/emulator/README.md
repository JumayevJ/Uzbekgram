# Android APK keyboard and TalkBack regression

Run **Android keyboard and accessibility** in GitHub Actions on `email-code-mobile-ui`. Set `apk_run_id` to a successful **Uzbekgram Android APK** run. It downloads that exact standalone APK, not an Expo Go or browser build.

The disposable API 35 Google APIs x86_64 emulator uses Gboard at density 320, with 320 and 390 dp screen widths in light and dark mode. The checks require a visible IME and compare each field/action bounds against the keyboard top. They verify email-code login, profile edits and saved values, then enable the installed TalkBack service and exercise labeled controls while it is bound. Injected taps do not prove human gesture recognition. Screenshots, UI hierarchies, IME/service state and logs are retained as Actions artifacts.

`fixture.py` is an isolated in-memory API reached through a temporary HTTPS Cloudflare tunnel. It sends no email and has no PostgreSQL or production credentials. This checks native UI, not live email delivery or Socket.IO messaging. The fixed code and session exist only in this test fixture and are never bundled into the app.

The test requires ADB, an Android emulator, Python 3.12 and `uiautomator2==3.5.0`. Environment: `FIXTURE_ORIGIN` (temporary HTTPS origin), `SCREEN_SIZE` (`640x1300` or `780x1688` physical pixels), `NIGHT_MODE` (`no` or `yes`). It installs `apk/Uzbekgram.apk`. Run only on a disposable emulator: it changes display, IME and accessibility settings.

TalkBack screenshots and service state verify interaction; they do not establish Uzbek speech pronunciation or physical-device behavior.
