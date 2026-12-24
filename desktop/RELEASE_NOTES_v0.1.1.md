# Pokayori Desktop v0.1.1

Pokayori v0.1.1 is a Windows desktop release for the cozy story library. This build opens the live Pokayori website in a dedicated, resizable desktop window.

## Download

- **Windows x64 installer** — `Pokayori_0.1.1_x64-setup.exe`
- **Windows executable** — `pokayori-desktop.exe`

For most users, download the installer and run it. The installer is the recommended way to create Windows shortcuts and register the app for uninstallation.

## Desktop changes

- Bumped the desktop version to **0.1.1**.
- Retained the Pokayori window title, resizable window, and branded Windows icon.
- Builds now run automatically when desktop files change on `main`.
- The Windows build checks the embedded executable icon against the source icon at 16, 24, 32, 48, 64, 128, and 256 pixels.
- The release includes both the standalone executable and an NSIS installer.

## Website improvements

The desktop window loads the deployed Pokayori website. The following improvements are included in the website code on `main` and become available when that code is deployed to Vercel.

### Discovery and navigation

- Dedicated catalog pages for Movies, TV, Anime, Donghua, Manga, and Manhwa.
- A refreshed Explore experience with featured books, compact filters, and a responsive story collection.
- Refined category navigation, search, and catalog loading states.

### Watching and reading

- Refined video control icons and loading messages.
- Resume and Skip Intro/Outro prompts positioned closer to the timeline.
- Improved episode labels and thumbnail handling.
- Episode layout controls remain available in the Episodes header and Settings.

### My Shelf and Continue

- Refined shelf categories and story popup interactions.
- Improved anime progress visibility and Continue ordering.
- Smooth mouse dragging and native touch scrolling in Continue.
- More consistent Continue card artwork sizing.

### Progress storage

- PostgreSQL-backed browser progress synchronization is available when the deployed server has a database configured.
- Existing local progress remains available in browser storage.
- Browser identity uses a private cookie. Account-based cross-device sign-in is currently unavailable.

## Requirements

- 64-bit Windows
- Microsoft Edge WebView2 Runtime
- Internet access to load Pokayori and its online features

End users do not need Node.js, Rust, or C++ Build Tools to run the installed app. The desktop app uses the live website and does not include an offline Next.js server.

## Installation and updates

1. Download `Pokayori_0.1.1_x64-setup.exe`.
2. Run the installer and follow the prompts.
3. Open Pokayori from the Start menu or desktop shortcut.
4. Check that the app opens and your shelf and progress are available.

The app and installer are **unsigned**. Windows may show an unknown publisher or SmartScreen warning. Only run installers obtained from a source you trust.

This release does not include an automatic desktop updater. Install a newer desktop release manually when one is available. Website changes can appear in the desktop app after the website is deployed.

## Build verification

- Windows desktop GitHub Actions build completed successfully.
- All three desktop configuration tests passed.
- The executable's embedded icon sizes matched the source artwork.
- The installer reports product version `0.1.1`.
- Both the installer and executable were confirmed unsigned.

The build verification covers packaging and configuration. Full playback and reader behavior depend on the deployed website, WebView2, network access, and the content available to the user.

## Known limitations

- An internet connection is required.
- Desktop WebView2 storage is separate from regular browser storage.
- Clearing app web storage can remove the browser identity used for progress synchronization.
- Some media features can behave differently in WebView2 depending on the available codecs and runtime version.

## Build details

- Desktop framework — Tauri 2 and Rust
- Windows installer — NSIS
- Build platform — GitHub Actions Windows runner
- Desktop build commit — `41441f7`
