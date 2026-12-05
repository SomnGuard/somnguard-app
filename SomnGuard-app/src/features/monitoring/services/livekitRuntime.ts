import Constants from 'expo-constants';
import { Platform } from 'react-native';

declare const require: (moduleName: string) => { registerGlobals: () => void };

let initialized = false;
let initializationError: string | null = null;

export function initializeLiveKit() {
  if (initialized || Platform.OS === 'web' || Constants.appOwnership === 'expo') return;

  try {
    // Load only in a native build. Importing the package eagerly can make Expo Go
    // or the web bundle fail before the MJPEG relay fallback can be used.
    // Expo Go has no native WebRTC module: MJPEG relay is the only mode.
    const { registerGlobals } = require('@livekit/react-native');
    registerGlobals();
    initialized = true;
    console.info('[LiveKit] WebRTC nativo listo (APK/dev-client)');
  } catch (error) {
    initializationError = error instanceof Error ? error.message : String(error);
    console.error('[LiveKit] Unable to register WebRTC globals:', error);
  }
}

export function isLiveKitReady() {
  return initialized;
}

export function getLiveKitInitializationError() {
  return initializationError;
}
