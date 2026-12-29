# CoHab for Android

A Trusted Web Activity: the app opens cohabapp.vercel.app full screen in Chrome, so sign-in,
notifications and updates all come from the website. It adds what a browser can't:

- `cohab://…` addresses (NFC tags written from inside the app open with one tap; Android 17
  asks "Open link?" for web-link tags).
- CoHab links from anywhere open in the app.

Build (no Gradle): `SDK=<sdk folder> LIBS=<androidx libs folder> bash android/build.sh`.
The SDK folder holds `bt/<build-tools>` and `pf/android-34` from dl.google.com; LIBS holds
androidx browser 1.8.0 and its dependencies from Google's Maven (see build.sh).
The signing key is `android/keys/cohab.jks`, kept out of git (Alex keeps a copy; keep it: updates must be signed with the same key,
and its fingerprint is in `public/.well-known/assetlinks.json`). Copy the built APK to
`public/download/CoHab.apk` so phones can download it from Settings.

## Releasing a new app version

Bump the version in three places together: `versionCode` in AndroidManifest.xml, `VERSION` in
Launch.java, and `LATEST_APP` in lib/app-version.ts. Build with the same signing key, copy the APK
Versions follow semantic versioning (MAJOR.MINOR.PATCH) and stay 0.x until CoHab is ready for 1.0.
The website's version in package.json is the real CoHab version: minor for new features, patch for
fixes. When the Android app is rebuilt, set its versionName to the website version at that time;
versionCode is just a counter that goes up by one with each build.
to public/download/CoHab.apk, and push. Phones on an older app then see "New app version available".
