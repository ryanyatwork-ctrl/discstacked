import { Capacitor } from '@capacitor/core';

// True inside the Google Play / App Store builds (Capacitor), false on discstacked.app.
export const isNativeApp = Capacitor.isNativePlatform();

// Links that leave the app (email sign-in, password reset, shared collections) must point
// at the real website; inside the store apps window.location.origin is an internal address.
export const siteOrigin = isNativeApp ? 'https://discstacked.app' : window.location.origin;
