import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCGzWEmwqISDCLI_vpGpCvHldSpkmC6BKE',
  authDomain: 'minegaurd-7881c.firebaseapp.com',
  projectId: 'minegaurd-7881c',
  storageBucket: 'minegaurd-7881c.firebasestorage.app',
  messagingSenderId: '100294966686',
  appId: '1:100294966686:web:717b1f6d212e36f05a6a8f',
  measurementId: 'G-PW2J6EDY5V',
};

export const emulated =
  import.meta.env.VITE_USE_EMULATORS === 'true' && ['localhost', '127.0.0.1'].includes(location.hostname);
const app = initializeApp(
  emulated
    ? {
        ...firebaseConfig,
        apiKey: 'demo-key',
        projectId: 'demo-mineguard',
        authDomain: 'demo-mineguard.firebaseapp.com',
      }
    : firebaseConfig,
);
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});
if (emulated) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
export default app;
