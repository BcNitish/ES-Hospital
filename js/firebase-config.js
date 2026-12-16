/* ==========================================================================
   MedIndex · ES Hospital — Firebase Configuration (js/firebase-config.js)
   Manages Firebase project configuration, initialization, and persistence.
   ========================================================================== */

/**
 * Placeholder Firebase Project Configuration.
 *
 * Real credentials are loaded at runtime from the server's /api/firebase-config
 * endpoint (which reads from the .env file). These placeholders are only used
 * as a last-resort fallback when the server is unreachable.
 *
 * You can also update these directly from the "System Settings" page or
 * the "Firebase Connection Manager" in the UI without editing this file!
 */
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
  measurementId: ''
};

/**
 * Cached server-fetched config (populated once on first load).
 */
let _serverConfig = null;

const STORAGE_KEY_FIREBASE_CONFIG = 'esh_firebase_config';
const STORAGE_KEY_FIREBASE_OVERRIDE = 'esh_firebase_enabled';

/**
 * Fetches Firebase configuration from the server's /api/firebase-config endpoint.
 * This keeps real API keys out of the source code (they live in .env, which is gitignored).
 */
async function fetchConfigFromServer() {
  if (_serverConfig) return _serverConfig;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch('/api/firebase-config', { cache: 'no-store', signal: controller.signal });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.projectId && data.apiKey) {
        _serverConfig = data;
        try {
          const cached = JSON.parse(localStorage.getItem(STORAGE_KEY_FIREBASE_CONFIG) || 'null');
          if (cached && cached.projectId && cached.projectId !== data.projectId) {
            localStorage.removeItem(STORAGE_KEY_FIREBASE_CONFIG);
            localStorage.removeItem(STORAGE_KEY_FIREBASE_OVERRIDE);
          } else {
            localStorage.setItem(STORAGE_KEY_FIREBASE_CONFIG, JSON.stringify(data));
          }
        } catch (_) {}
        return _serverConfig;
      }
    }
  } catch (e) {
    console.warn('[Firebase Config] Could not fetch config from server:', e.message);
  }
  return null;
}

/**
 * Retrieves the currently active Firebase configuration.
 * Checks localStorage first for user-customized keys, then falls back to
 * server-loaded config, then to the placeholder DEFAULT_FIREBASE_CONFIG.
 */
function getActiveFirebaseConfig() {
  if (_serverConfig && _serverConfig.projectId && _serverConfig.apiKey) {
    return Object.assign({}, _serverConfig);
  }
  try {
    const custom = localStorage.getItem(STORAGE_KEY_FIREBASE_CONFIG);
    if (custom) {
      const parsed = JSON.parse(custom);
      // If cached config in localStorage was the old placeholder, purge it so the real project is used!
      if (
        parsed &&
        (parsed.projectId === 'es-hospital-medindex' ||
          (parsed.apiKey && parsed.apiKey.includes('Placeholder')))
      ) {
        localStorage.removeItem(STORAGE_KEY_FIREBASE_CONFIG);
      } else if (parsed && parsed.projectId && parsed.apiKey) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Firebase Config] Failed to parse custom config from localStorage:', e);
  }
  // Prefer server-loaded config over empty placeholders
  if (_serverConfig && _serverConfig.projectId && _serverConfig.apiKey) {
    return Object.assign({}, _serverConfig);
  }
  return Object.assign({}, DEFAULT_FIREBASE_CONFIG);
}

/**
 * Saves a new custom Firebase configuration into localStorage and triggers re-init.
 */
function saveFirebaseConfig(config) {
  if (!config || !config.projectId || !config.apiKey) {
    throw new Error('Valid Project ID and API Key are required.');
  }
  localStorage.setItem(STORAGE_KEY_FIREBASE_CONFIG, JSON.stringify(config));
  localStorage.setItem(STORAGE_KEY_FIREBASE_OVERRIDE, 'true');
  return true;
}

/**
 * Clears custom Firebase configuration and restores defaults.
 */
function resetFirebaseConfig() {
  localStorage.removeItem(STORAGE_KEY_FIREBASE_CONFIG);
  localStorage.removeItem(STORAGE_KEY_FIREBASE_OVERRIDE);
}

/**
 * Determines whether the configuration points to a real Firebase project or placeholder demo keys.
 */
function isFirebaseRealConfig(cfg) {
  const config = cfg || getActiveFirebaseConfig();
  if (!config || !config.apiKey || !config.projectId) return false;
  if (config.apiKey.includes('Placeholder') || config.projectId === 'es-hospital-medindex') {
    return false;
  }
  // Any non-empty, non-placeholder config is considered real
  return config.apiKey.length > 0 && config.projectId.length > 0;
}

/**
 * Safe initializer for Firebase Compat SDK.
 */
let firebaseAppInstance = null;
let firebaseAuthInstance = null;
let firebaseDbInstance = null;
let firebaseStorageInstance = null;
let _firestoreConfigured = false;

async function initFirebase() {
  // Try to fetch config from server first (loads .env keys)
  await fetchConfigFromServer();

  if (typeof firebase === 'undefined') {
    console.warn('[Firebase] Firebase SDK script not found on this page.');
    return {
      success: false,
      reason: 'SDK_NOT_LOADED',
      app: null,
      auth: null,
      db: null
    };
  }

  const config = getActiveFirebaseConfig();

  // Guard: if config is still empty (no .env, no localStorage), warn and bail
  if (!config.apiKey || !config.projectId) {
    console.warn('[Firebase] No Firebase credentials configured. Set them in .env or System Settings.');
    return {
      success: false,
      reason: 'NO_CREDENTIALS',
      app: null,
      auth: null,
      db: null
    };
  }

  try {
    // Avoid re-initializing if already done
    if (!firebase.apps || firebase.apps.length === 0) {
      firebaseAppInstance = firebase.initializeApp(config);
    } else {
      firebaseAppInstance = firebase.app();
    }

    if (firebase.auth) {
      firebaseAuthInstance = firebase.auth();
    }
    if (firebase.firestore) {
      firebaseDbInstance = firebase.firestore();
      // Auto-detect long polling improves reliability in Firefox / Zen Browser and proxied networks,
      // and avoiding multi-tab IndexedDB persistence prevents tab-lease deadlocks on navigation.
      if (!_firestoreConfigured) {
        try {
          firebaseDbInstance.settings({
            experimentalAutoDetectLongPolling: true,
            merge: true
          });
          _firestoreConfigured = true;
        } catch (err) {
          // Ignored if Firestore settings are already initialized for this app
        }
      }
    }
    if (firebase.storage) {
      firebaseStorageInstance = firebase.storage();
    }

    return {
      success: true,
      isReal: isFirebaseRealConfig(config),
      config: config,
      app: firebaseAppInstance,
      auth: firebaseAuthInstance,
      db: firebaseDbInstance,
      storage: firebaseStorageInstance
    };
  } catch (err) {
    console.error('[Firebase] Initialization error:', err);
    return {
      success: false,
      reason: err.message,
      app: null,
      auth: null,
      db: null
    };
  }
}

// Expose globally
window.ESH_FIREBASE_CONFIG = {
  get: getActiveFirebaseConfig,
  save: saveFirebaseConfig,
  reset: resetFirebaseConfig,
  isReal: isFirebaseRealConfig,
  init: initFirebase,
  defaults: DEFAULT_FIREBASE_CONFIG,
  fetchFromServer: fetchConfigFromServer
};
