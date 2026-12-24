# DiscStacked store apps (Google Play and App Store)

The Android and iPhone apps are Capacitor wrappers around the same site. The built
site in `dist/` ships inside the app, so it opens offline and doesn't depend on
discstacked.app being up for the app shell. Data still comes from Supabase.

- App id: `app.discstacked` (both stores)
- Android: target and compile SDK 36 (Google Play's current rule), min SDK 24
- Icon: Ryan's silver arrow-and-stack mark on black (`assets/`), no name text, no white border.
  Splash: the same mark on black.

## What changes inside the store apps

- Sign-up and password-reset emails link to https://discstacked.app, not the app's internal address.
- "Share my collection" links point at https://discstacked.app/share/...
- Artwork loads straight from the image sites (the website's /img proxy is only needed
  because browser ad blockers block those sites; the apps aren't affected).
- The website's service worker is off inside the apps.
- Camera barcode scanning: Android asks for the camera permission; iPhone shows
  "DiscStacked uses the camera to scan barcodes on your discs and games."
- The website behaves exactly as before.

Known gap: CSV/JSON export downloads may not save inside the Android app (web views don't
handle file downloads). Export from discstacked.app until that's handled.

## Build on the main PC (PowerShell 7, regular window)

```powershell
& {
  if (-not (Test-Path 'D:\Projects\discstacked')) { Write-Host 'D:\Projects\discstacked not found - stopping.' -ForegroundColor Red; return }
  Set-Location 'D:\Projects\discstacked'
  git fetch origin
  git switch store-icon
  git pull
  # Public values only (they are already inside the website's JavaScript).
  @(
    'VITE_SUPABASE_URL=https://ykyneinxsgcdjejmlxkg.supabase.co'
    'VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_MEfAwZY-IqPSvGtrARNOCw_7N793vNp'
  ) | Set-Content -Encoding utf8 .env.production.local
  npm ci
  npm run cap:sync
  npx cap open android
}
```

Android Studio then builds the signed bundle (Build > Generate Signed App Bundle).
The keystore and its password are yours; keep them out of the repo.

The iPhone app needs a Mac (or a cloud Mac service) and an Apple Developer account ($99/year).

## Store checklist

- Account deletion: in-app Delete account (PR 26) must be merged before submitting.
  Apple requires it for apps with sign-up.
- Privacy policy URL: https://discstacked.app/privacy
- Google Play data safety: email address and collection data (account), crash/analytics via PostHog.
- Screenshots: phone screenshots from the app, 1080x1920 or larger.
- Store icons: `store-assets/app-store-icon-1024.png`, `store-assets/play-icon-512.png`.
- Store listing copy and screenshot plan: `docs/STORE-LISTING.md`.
