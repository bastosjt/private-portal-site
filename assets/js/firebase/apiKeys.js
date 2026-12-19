import { db } from './config.js?v=159';
import {
  doc,
  getDoc,
  setDoc,
  Timestamp,
} from 'https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js';
import {
  TMDB_READ_ACCESS_TOKEN,
  setTmdbReadAccessToken,
} from '../lib/tmdb-config.js?v=159';
import {
  GOOGLE_PLACES_API_KEY,
  setGooglePlacesApiKey,
} from '../lib/google-places-config.js?v=159';
import {
  EXABASE_API_KEY,
  setExabaseApiKey,
} from '../lib/exabase-config.js?v=159';
import { devWarn } from '../lib/dev-log.js?v=159';
import * as googlePlacesConfig from '../lib/google-places-config.js?v=159';

const API_KEYS_DOC = doc(db, 'space', 'apiKeys');

const LOCAL_KEYS = {
  tmdbReadAccessToken: TMDB_READ_ACCESS_TOKEN,
  googlePlacesApiKey: GOOGLE_PLACES_API_KEY,
  exabaseApiKey: EXABASE_API_KEY,
};

function applyKeys(data = {}) {
  if (data.tmdbReadAccessToken) setTmdbReadAccessToken(data.tmdbReadAccessToken);
  if (data.googlePlacesApiKey) setGooglePlacesApiKey(data.googlePlacesApiKey);
  if (data.exabaseApiKey) setExabaseApiKey(data.exabaseApiKey);
}

function hasAnyKey(data = {}) {
  return Boolean(
    data.tmdbReadAccessToken
    || data.googlePlacesApiKey
    || data.exabaseApiKey,
  );
}

function seedPayload() {
  const googlePlacesApiKey = String(
    googlePlacesConfig.GOOGLE_PLACES_FIRESTORE_KEY || '',
  ).trim();

  return {
    tmdbReadAccessToken: String(LOCAL_KEYS.tmdbReadAccessToken || '').trim(),
    googlePlacesApiKey,
    exabaseApiKey: String(LOCAL_KEYS.exabaseApiKey || '').trim(),
  };
}

export async function loadApiKeysFromFirestore() {
  try {
    const snapshot = await getDoc(API_KEYS_DOC);
    if (snapshot.exists()) applyKeys(snapshot.data() || {});
  } catch (err) {
    devWarn('loadApiKeysFromFirestore:', err.message);
  }

  // En local, les clés du fichier gitignoré restent prioritaires.
  applyKeys(LOCAL_KEYS);

  if (!hasAnyKey(LOCAL_KEYS)) return;

  try {
    const snapshot = await getDoc(API_KEYS_DOC);
    const existing = snapshot.exists() ? (snapshot.data() || {}) : {};
    const seed = seedPayload();
    const patch = {};

    for (const [field, value] of Object.entries(seed)) {
      if (value && !existing[field]) patch[field] = value;
    }

    // La clé Google locale ne doit pas rester celle du site en ligne.
    if (
      seed.googlePlacesApiKey
      && existing.googlePlacesApiKey
      && existing.googlePlacesApiKey === LOCAL_KEYS.googlePlacesApiKey
      && existing.googlePlacesApiKey !== seed.googlePlacesApiKey
    ) {
      patch.googlePlacesApiKey = seed.googlePlacesApiKey;
    }

    if (!Object.keys(patch).length) return;

    await setDoc(API_KEYS_DOC, {
      ...patch,
      updatedAt: Timestamp.now(),
    }, { merge: true });
  } catch (err) {
    devWarn('seedApiKeysFromLocalIfNeeded:', err.message);
  }
}

export function clearApiKeys() {
  setTmdbReadAccessToken('');
  setGooglePlacesApiKey('');
  setExabaseApiKey('');
}
