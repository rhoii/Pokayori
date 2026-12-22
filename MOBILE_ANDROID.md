# Pokayori for Android

The Android project launches the deployed Pokayori site as a Trusted Web Activity (TWA). It uses the same live Next.js application and browser storage as the Android browser. The APK needs an internet connection and does not bundle the Next.js server or media. Playback and fullscreen behavior depend on the device, browser and configured source.

## Build a debug APK

Install Android Studio, JDK 17 or newer, Android SDK Platform 36 and the Android SDK build tools. Set `JAVA_HOME` to the JDK and configure the SDK in Android Studio or set `ANDROID_HOME` to its directory.

On Windows, from the repository root:

```powershell
cd android
.\gradlew.bat assembleDebug
```

On macOS or Linux, use `sh ./gradlew assembleDebug` inside `android`. The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Install it with Android Studio or `adb install -r` followed by the APK path.

Alternatively, after pushing these files to GitHub, run **Android debug APK** from the Actions tab and download the `pokayori-debug-apk` artifact.

## Verify the website association

The application ID is `app.pokayori.mobile` and the site is `https://pokayori.vercel.app`. Change both the Android manifest and the asset-link generator if you choose a different application ID. Update the manifest URL and host if the deployment domain changes.

Run `gradlew.bat signingReport` on Windows, or `sh ./gradlew signingReport` on macOS/Linux, from `android`. Copy the SHA-256 fingerprint for the signing certificate. From the repository root, generate the association file:

```bash
node scripts/generate-assetlinks.mjs SHA256_FINGERPRINT
```

Replace the argument with the colon-separated fingerprint. Multiple fingerprints can be supplied. Deploy `public/.well-known/assetlinks.json` at `https://pokayori.vercel.app/.well-known/assetlinks.json`. Without a matching association, the browser falls back to a Custom Tab with browser UI.

## Release signing

Create and securely store a release keystore. Set `POKAYORI_KEYSTORE`, `POKAYORI_STORE_PASSWORD`, `POKAYORI_KEY_ALIAS` and `POKAYORI_KEY_PASSWORD` in the build environment, then run `assembleRelease` or `bundleRelease`. Generate the association using the release signing certificate fingerprint. For Google Play App Signing, use the app signing certificate fingerprint from Play Console for the distributed app.

Keep keystores and passwords out of Git. Test the signed build and website association on an Android device before publishing.
