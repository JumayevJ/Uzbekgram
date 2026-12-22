# Android verification audit

## Scope: 0.5.1 to 0.5.2

- Confirmed native defect: Android API 35 keyboard overlays the 0.5.1 email input and submit action at 320 dp. Browser viewport simulation had not reproduced this.
- Fix implemented: Android keyboard avoidance with safe-area offset for sign-in, chat and profile. Native keyboard checks passed at both widths/themes. All four automated TalkBack-bound control runs passed; 320 dp dark passed on retry. Evidence: https://github.com/JumayevJ/Uzbekgram/actions/runs/51033264920.
- Passed locally: mobile TypeScript, Android Expo bundle, three structure tests, API and web production builds.
- Native tests use a standalone release APK and real Android Gboard/TalkBack. The observer injects control taps while verifying TalkBack is bound; this is not a human gesture or speech-quality test. Their HTTPS server is an isolated in-memory test fixture. They do not verify production email, live Socket.IO delivery or physical devices.
- No schema changes, database writes, credential changes or deployed server changes in this task.
- The APK workflow uses beta/debug signing. Store distribution signing, physical devices, Uzbek speech pronunciation and iOS remain outside the current verification.

## Web GUI refresh

Six Chromium viewport/theme combinations passed using isolated HTTP fixtures. Web/API production builds and structure tests passed. Native dialog focus/Escape and profile save were exercised. Production deployment and live socket delivery were not tested in this UI task.
