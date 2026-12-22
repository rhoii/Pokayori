# Pokayori Mobile

The Expo app lives in `mobile/`. Home, Explore, story details and My Shelf use native React Native views. The catalog comes from the deployed Pokayori API. Watch and Read open the existing web experience inside a WebView.

## Try it on a phone

Install Expo Go on your phone, then run:

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code from Expo Go. Your phone and computer should be on the same network. Use a compatible Expo Go version for the project’s SDK.

## Build an APK in the cloud

From `mobile/`, sign in to your Expo account and initialize the project:

```bash
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile preview
```

Follow the signing prompts. The preview profile produces an installable APK. Expo uploads the mobile project to its build service. Android Studio is not required for this cloud build.

## Checks

```bash
npm run typecheck
npm run lint
```

Run these commands from `mobile/`.

## Current limitations

The app requires internet access. Mobile shelf saves are stored on the device separately from the website’s browser storage. Playback and reading progress inside the WebView remain in that WebView’s storage. The native shelf does not yet sync progress with the website or WebView. Playback, subtitles and fullscreen need testing on a real Android device.

The earlier Trusted Web Activity project in `android/` is a separate optional approach. Expo builds use `mobile/` and `mobile/eas.json`.
