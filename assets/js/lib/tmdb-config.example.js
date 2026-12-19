/** Copier en tmdb-config.js. En production, le token est chargé depuis Firestore après connexion. */
export let TMDB_READ_ACCESS_TOKEN = '';

export function setTmdbReadAccessToken(token) {
  TMDB_READ_ACCESS_TOKEN = String(token || '').trim();
}

export function isTmdbConfigured() {
  return Boolean(TMDB_READ_ACCESS_TOKEN);
}
