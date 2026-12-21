# Pokayori desktop

The Windows desktop shell uses Tauri 2 and Rust with WebView2. It opens the deployed Pokayori website. Next.js routes, providers and backend processing run on the deployed server; no Node server runs inside the desktop application. An internet connection is required. Desktop web storage is separate from your browser's storage.

## Windows setup

Install [Rust](https://rustup.rs/), [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with Desktop development with C++, and Node.js. Windows 10/11 normally includes WebView2.

From PowerShell:

```powershell
cd D:\Pokayori\desktop
npm install
npm run dev
npm run build
```

`npm run dev` opens the deployed site. To develop against the local website, start `npm run dev` from `D:\Pokayori` in a separate terminal, then run `npm run dev:local` from `D:\Pokayori\desktop`. Close both processes when finished. Production builds always use the deployed site.

The executable is in `src-tauri/target/release/pokayori-desktop.exe` and the installer is in `src-tauri/target/release/bundle/nsis/`.

The shell grants no native commands to the remote website. Features depend on the deployed site and WebView2 support.

End users need the WebView2 runtime, normally included with Windows 10/11. The NSIS installer checks for it. Node.js and Rust are only needed to build the app.

## Verification

Run `npm test` for configuration checks and `npm run test:live` for deployed route and catalog checks. These HTTP checks do not verify media playback or local storage.

On a Windows desktop build, open Home and Explore, visit a story, watch a supported video with subtitles, read a chapter, and save progress. Restart the app and verify the saved position, shelf and theme. Close the window and confirm the Pokayori process exits. Test any provider requiring authentication or DRM separately.

## Build on GitHub

After committing these files, open Actions → Windows desktop → Run workflow. Download the `pokayori-windows` artifact from the completed run for the executable and NSIS installer. Builds are unsigned unless signing is configured separately.
