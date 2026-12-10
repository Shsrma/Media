import { type Analytics, getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics'
import { type FirebaseApp, getApps, initializeApp } from 'firebase/app'
import { type AppCheck, initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'
import { type Auth, browserLocalPersistence, connectAuthEmulator, getAuth, setPersistence } from 'firebase/auth'
import { connectFirestoreEmulator, type Firestore, getFirestore } from 'firebase/firestore'
import { connectFunctionsEmulator, type Functions, getFunctions } from 'firebase/functions'
import { connectStorageEmulator, type FirebaseStorage, getStorage } from 'firebase/storage'

export interface FirebaseWebConfig {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
  measurementId?: string
}

/**
 * Reads a required Vite env var and fails loudly (not with a silently
 * broken Firebase app) if it is missing — Firebase config is never
 * invented or defaulted to a placeholder value in this codebase.
 */
function readRequiredEnv(name: keyof ImportMetaEnv): string {
  const value = import.meta.env[name]
  if (!value) {
    throw new Error(
      `Missing required environment variable "${name}". Copy .env.example to .env.local and ` +
        'fill in your Firebase web app config, or set VITE_USE_FIREBASE_EMULATORS=true with the ' +
        'dummy emulator values documented in docs/FIREBASE_SETUP.md.',
    )
  }
  return value
}

function buildFirebaseConfig(): FirebaseWebConfig {
  return {
    apiKey: readRequiredEnv('VITE_FIREBASE_API_KEY'),
    authDomain: readRequiredEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: readRequiredEnv('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: readRequiredEnv('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: readRequiredEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: readRequiredEnv('VITE_FIREBASE_APP_ID'),
    // Optional — Analytics is never initialized unless this is set AND the
    // environment supports it AND we're not running against emulators.
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
  }
}

export const USE_EMULATORS = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true'
export const FUNCTIONS_REGION = import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || 'asia-south1'

function createFirebaseApp(): FirebaseApp {
  const existingApps = getApps()
  if (existingApps.length > 0) {
    return existingApps[0]
  }
  return initializeApp(buildFirebaseConfig())
}

export const app: FirebaseApp = createFirebaseApp()
export const auth: Auth = getAuth(app)
export const db: Firestore = getFirestore(app)
export const storage: FirebaseStorage = getStorage(app)
export const functions: Functions = getFunctions(app, FUNCTIONS_REGION)

// Keep the signed-in session across browser restarts by default.
void setPersistence(auth, browserLocalPersistence)

let emulatorsConnected = false

/**
 * Points every Firebase client SDK at the local Emulator Suite instead of a
 * real backend. Ports match firebase.json. Idempotent and safe to call more
 * than once (e.g. from HMR) — only ever connects once per page load.
 */
function connectEmulatorsOnce(): void {
  if (!USE_EMULATORS || emulatorsConnected) return
  emulatorsConnected = true

  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)

   
  console.info('[firebase] Connected to local Emulator Suite (VITE_USE_FIREBASE_EMULATORS=true).')
}

connectEmulatorsOnce()

let appCheckInstance: AppCheck | null = null

/**
 * App Check is optional and is never initialized against the emulators
 * (the emulators do not enforce it, and the reCAPTCHA provider would fail
 * outside a real deployed origin). Call this once from app startup code
 * once a real App Check site key has been configured — see
 * docs/FIREBASE_SETUP.md.
 */
export function initAppCheck(): AppCheck | null {
  if (USE_EMULATORS || appCheckInstance) {
    return appCheckInstance
  }

  const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY
  if (!siteKey) {
     
    console.warn(
      '[firebase] VITE_FIREBASE_APPCHECK_SITE_KEY is not set — App Check is NOT enabled. ' +
        'See docs/FIREBASE_SETUP.md before deploying to production.',
    )
    return null
  }

  appCheckInstance = initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(siteKey),
    isTokenAutoRefreshEnabled: true,
  })
  return appCheckInstance
}

let analyticsInstance: Analytics | null = null
let analyticsInitPromise: Promise<Analytics | null> | null = null

/**
 * Analytics has no emulator and is never initialized against one, never
 * initialized without a measurement id, and never initialized in an
 * environment that doesn't support it (e.g. SSR, some browser privacy
 * modes) — `firebase/analytics`'s own `isSupported()` check decides that,
 * not a hand-rolled guess. Not called automatically at app startup; call it
 * explicitly once a cookie/privacy decision has been made for this app.
 */
export function initAnalytics(): Promise<Analytics | null> {
  if (USE_EMULATORS) {
    return Promise.resolve(null)
  }
  if (analyticsInstance) {
    return Promise.resolve(analyticsInstance)
  }
  if (analyticsInitPromise) {
    return analyticsInitPromise
  }

  const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
  if (!measurementId) {
    console.warn('[firebase] VITE_FIREBASE_MEASUREMENT_ID is not set — Analytics is NOT enabled.')
    return Promise.resolve(null)
  }

  analyticsInitPromise = isAnalyticsSupported().then((supported) => {
    if (!supported) {
      console.warn('[firebase] Analytics is not supported in this environment — skipping.')
      return null
    }
    analyticsInstance = getAnalytics(app)
    return analyticsInstance
  })
  return analyticsInitPromise
}
