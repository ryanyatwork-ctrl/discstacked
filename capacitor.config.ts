import type { CapacitorConfig } from '@capacitor/cli';

// Store apps for Google Play and the App Store. The built site in dist/ ships inside the app.
const config: CapacitorConfig = {
  appId: 'app.discstacked',
  appName: 'DiscStacked',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0a0a0c',
  },
  ios: {
    backgroundColor: '#0a0a0c',
    contentInset: 'always',
  },
};

export default config;
