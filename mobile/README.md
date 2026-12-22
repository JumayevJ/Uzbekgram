# Uzbekgram mobile (Android / iOS)

Android 0.5.2 uses the email-code sign-in and registration flow with a six-cell code field and resend timer. The inbox provides **Yangi suhbat**, **Qidiruv**, **O‘qilmagan** and **Profil**. Tap a message to open **Xabar amallari** for reactions, replies and editing or deleting your own messages. File uploads and voice recording have labeled controls. The light/dark preference is saved on the device. The Android keyboard is handled explicitly for edge-to-edge screens. See the [0.5.1 interface screenshots](screenshots/0.5.1) and [native emulator test guide](tests/emulator/README.md).

This Expo React Native application uses the same API and PostgreSQL data as the web app. It is not a WebView.

## Android test APK

Open the repository's Actions tab → **Uzbekgram Android APK** → select a successful run → **Artifacts → Uzbekgram-Android**. Extract the ZIP to obtain `Uzbekgram.apk`. The CI artifact uses a development signing key for closed beta testing. New installs start with `https://uzbekgram-beta.onrender.com` filled in. The origin remains editable for other trusted HTTPS environments. Existing sessions keep the origin they were created with. The workflow checks that the configured origin is present in the bundled app before uploading the APK.

Download [Android 0.5.2 APK](https://github.com/JumayevJ/Uzbekgram/releases/download/android-v0.5.2/Uzbekgram-0.5.2.apk). See [PROGRESS.md](../PROGRESS.md) for verification details. Actions artifacts are retained for 14 days.

To change the API origin, open **Server sozlamalari**. The field accepts a hostname or a full HTTPS login page URL. **Standart manzilni tiklash** restores the beta origin.

## Local development

Run the existing root API/database using the root README; run `npm ci` in this directory. For local devices, use a trusted HTTPS reverse proxy or development emulator networking. Native HTTP is permitted by the JS client only in development, but the native OS may still block it. Do not send credentials over plaintext networks.

```bash
npm run check
npm run export:android
npm run export:ios
npx expo prebuild --platform android --no-install
npm run android
# macOS + Xcode and an appropriate signing identity:
npm run ios
```

## Push configuration (optional, disabled by default)

An Expo project with its own project UUID and Firebase Cloud Messaging configuration (Android) or APNs credentials (iOS) is required. Set `EXPO_PUBLIC_PROJECT_ID` before building, and `GOOGLE_SERVICES_JSON` to the path of your own Firebase configuration file for Android. Configure the provider credentials with your own Expo project. On the API, set `EXPO_PUSH_ENABLED=true` and optionally `EXPO_PUSH_ACCESS_TOKEN`. Tap **Bildirishnoma** in the mobile app to request permission and register the device. Tokens are linked to a valid session; revoked/expired sessions are excluded. Generic notifications do not contain message content. No provider credentials or actual notification delivery have been tested yet. See https://docs.expo.dev/push-notifications/push-notifications-setup/.

## Media limitations

JPEG, PNG, MP4 video, M4A/MP3/Ogg audio up to 8 MiB per upload. Media is stored in PostgreSQL for this MVP and the download endpoint verifies membership. Device sharing/opening uses the system share sheet, not a built-in player. Audio recording uses the microphone permission. File signatures and size are validated, but this is not malware scanning, full decoding, transcoding or streaming. Production needs private object storage, upload quotas, scanning and rate controls. Do not enable public production media yet.
