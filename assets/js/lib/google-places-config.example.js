/** Copier en google-places-config.js. En production, la clé est chargée depuis Firestore après connexion. */
export let GOOGLE_PLACES_API_KEY = '';
export const GOOGLE_PLACES_FIRESTORE_KEY = '';

export function setGooglePlacesApiKey(apiKey) {
  GOOGLE_PLACES_API_KEY = String(apiKey || '').trim();
}

export function isGooglePlacesConfigured() {
  return Boolean(GOOGLE_PLACES_API_KEY);
}
