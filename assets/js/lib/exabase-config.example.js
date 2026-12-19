/** Copier en exabase-config.js. En production, la clé est chargée depuis Firestore après connexion. */
export let EXABASE_API_KEY = '';

export function setExabaseApiKey(apiKey) {
  EXABASE_API_KEY = String(apiKey || '').trim();
}

export function isExabaseConfigured() {
  return Boolean(EXABASE_API_KEY);
}
