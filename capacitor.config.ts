import type { CapacitorConfig } from '@capacitor/cli';
import type {} from '@capacitor/status-bar';

const config: CapacitorConfig = {
  appId: 'fr.rassemblerpourregner.app',
  appName: 'Rassembler pour Régner',
  webDir: 'dist',
  backgroundColor: '#090D16',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  android: {
    backgroundColor: '#090D16',
  },
  ios: {
    backgroundColor: '#090D16',
    contentInset: 'never',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#090D16',
    },
  },
};

export default config;
