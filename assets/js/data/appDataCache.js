import { HOME_CATEGORIES } from '../config.js?v=160';
import { fetchAllItems } from '../firebase/firestore.js?v=159';
import { loadDailyPicks, resetDailyPicksLoadState } from '../firebase/dailyPicks.js?v=159';
import { getStraightLineDistanceKm } from '../lib/geo-utils.js?v=159';
import { hasActivityLimitedDuration } from '../pages/activites/scheduleDisplay.js?v=159';
import { getItemLocationLabel } from '../lib/item-location.js?v=159';
import { initSpaceSettings, clearSpaceSettingsCache } from '../lib/space-settings.js?v=159';
import { shouldShowInGlobalCategoryList } from '../lib/travel-link.js?v=159';
import { normalizeItemTags } from '../lib/item-tags.js?v=159';
import { Timestamp } from 'https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js';

export const ITEM_COLLECTIONS = HOME_CATEGORIES.map((cat) => cat.id);

export const PICK_SCOPES = ['activities', 'restaurants', 'movies'];

/** Chargées en priorité (splash + accueil + mode voyage). */
export const PRIMARY_COLLECTIONS = ['activities', 'restaurants', 'movies', 'wishlist', 'travels', 'decorations'];
/** Différées en requestIdleCallback pour libérer le thread au first paint. */
export const SECONDARY_COLLECTIONS = [];
export const PRIMARY_PICK_SCOPES = ['activities', 'restaurants', 'movies'];
export const SECONDARY_PICK_SCOPES = [];

const itemsCache = new Map();
let prefetchPromise = null;
let secondaryPrefetchPromise = null;
let backgroundRefreshPromise = null;
let cacheLoadedAt = 0;
let lastRefreshStartedAt = 0;
const secondaryPrefetchListeners = new Set();
const prefetchProgressListeners = new Set();

/** Cache périmé après 15 min — refresh silencieux au prochain trigger. */
const CACHE_STALE_MS = 15 * 60 * 1000;
/** Onglet caché ≥ 3 min → refresh au retour (sync entre les deux comptes). */
const TAB_HIDDEN_STALE_MS = 3 * 60 * 1000;
/** Anti-spam : max 1 refresh réseau toutes les 2 min. */
const MIN_REFRESH_INTERVAL_MS = 2 * 60 * 1000;

function markCacheFresh() {
  cacheLoadedAt = Date.now();
}

export function getCacheAgeMs() {
  if (!cacheLoadedAt) return Infinity;
  return Date.now() - cacheLoadedAt;
}

export function shouldBackgroundRefresh({ hiddenDurationMs = 0 } = {}) {
  if (!isPrefetchComplete()) return false;
  if (backgroundRefreshPromise) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;

  const now = Date.now();
  if (lastRefreshStartedAt && now - lastRefreshStartedAt < MIN_REFRESH_INTERVAL_MS) {
    return false;
  }

  if (getCacheAgeMs() >= CACHE_STALE_MS) return true;
  if (hiddenDurationMs >= TAB_HIDDEN_STALE_MS) return true;
  return false;
}

async function runBackgroundRefresh() {
  await Promise.all([
    ...ITEM_COLLECTIONS.map((collection) => ensureItems(collection, { force: true })),
    ...PICK_SCOPES.map((scope) => loadDailyPicks(scope, { force: true })),
  ]);
  markCacheFresh();
}

/**
 * Refresh silencieux si le cache est périmé ou l'onglet était longtemps caché.
 * Non bloquant — retourne null si aucun refresh n'est nécessaire.
 */
export function scheduleBackgroundRefreshIfNeeded({ hiddenDurationMs = 0 } = {}) {
  if (!shouldBackgroundRefresh({ hiddenDurationMs })) return null;

  lastRefreshStartedAt = Date.now();
  backgroundRefreshPromise = runBackgroundRefresh()
    .catch((err) => {
      console.warn('scheduleBackgroundRefreshIfNeeded:', err.message);
    })
    .finally(() => {
      backgroundRefreshPromise = null;
    });

  return backgroundRefreshPromise;
}

function scheduleIdleWork(callback) {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => callback(), { timeout: 2500 });
  } else {
    setTimeout(callback, 16);
  }
}

function notifySecondaryPrefetchDone() {
  secondaryPrefetchListeners.forEach((listener) => {
    try {
      listener();
    } catch (err) {
      console.warn('secondaryPrefetch listener:', err);
    }
  });
}

function startSecondaryPrefetch() {
  if (secondaryPrefetchPromise) return secondaryPrefetchPromise;

  secondaryPrefetchPromise = Promise.all([
    ...SECONDARY_COLLECTIONS.map((collection) => ensureItems(collection)),
    ...SECONDARY_PICK_SCOPES.map((scope) => loadDailyPicks(scope)),
  ])
    .then(() => {
      markCacheFresh();
      notifySecondaryPrefetchDone();
    })
    .catch((err) => {
      secondaryPrefetchPromise = null;
      console.warn('startSecondaryPrefetch:', err.message);
      throw err;
    });

  return secondaryPrefetchPromise;
}

function scheduleSecondaryPrefetch() {
  if (secondaryPrefetchPromise) return secondaryPrefetchPromise;

  return new Promise((resolve) => {
    scheduleIdleWork(() => {
      startSecondaryPrefetch().finally(resolve);
    });
  });
}

export function onSecondaryPrefetchDone(listener) {
  secondaryPrefetchListeners.add(listener);
  return () => secondaryPrefetchListeners.delete(listener);
}

function emitPrefetchProgress(completed, total) {
  for (const listener of prefetchProgressListeners) {
    listener(completed, total);
  }
}

/** Écoute la progression du prefetch primaire (collections + pioches + settings). */
export function onPrefetchProgress(listener) {
  prefetchProgressListeners.add(listener);
  return () => prefetchProgressListeners.delete(listener);
}

function getItemCreatedAtMs(item) {
  const createdAt = item?.createdAt;
  if (!createdAt) return 0;
  if (typeof createdAt.toDate === 'function') return createdAt.toDate().getTime();
  if (createdAt instanceof Date) return createdAt.getTime();
  const parsed = new Date(createdAt).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function hasCachedItems(collectionName) {
  return itemsCache.has(collectionName);
}

export function getCachedItems(collectionName) {
  return itemsCache.get(collectionName) ?? null;
}

export function findCachedItemById(collectionName, itemId) {
  const items = itemsCache.get(collectionName);
  if (!items || !itemId) return null;
  return items.find((item) => item.id === itemId) ?? null;
}

export function getCollectionCountFromCache(collectionName, { excludeTravelLinked = false } = {}) {
  const items = itemsCache.get(collectionName) ?? [];
  if (!excludeTravelLinked) return items.length;
  return items.filter((item) => shouldShowInGlobalCategoryList(item, collectionName)).length;
}

export function getRecentItemsFromCache(collectionName, max = 3) {
  const items = itemsCache.get(collectionName);
  if (!items) return [];
  return items.slice(0, max);
}

export function getUnifiedRecentItemsFromCache(max = 6) {
  const entries = HOME_CATEGORIES.flatMap((cat) => {
    const items = itemsCache.get(cat.id) ?? [];
    return items.map((item) => ({
      category: cat,
      item,
      createdAt: getItemCreatedAtMs(item),
    }));
  });

  return entries
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, max);
}

const MAP_MARKER_SOURCES = [
  { collection: 'activities' },
  { collection: 'restaurants' },
  { collection: 'travels' },
];

let mapMarkersCache = null;
let mapMarkersCacheVersion = 0;
let mapMarkersBuiltVersion = -1;

function invalidateMapMarkersCache() {
  mapMarkersCacheVersion += 1;
  mapMarkersCache = null;
}

function buildMapMarkersFromCache() {
  const markers = [];

  for (const item of itemsCache.get('activities') ?? []) {
    if (!hasMapCoordinates(item)) continue;
    markers.push({
      categoryId: 'activities',
      id: item.id,
      title: item.nom || 'Sans titre',
      coordinates: [item.longitude, item.latitude],
      done: getItemDoneState(item),
      limitedDuration: hasActivityLimitedDuration(item),
      travelId: item.travelId || '',
      tags: normalizeItemTags(item.tags),
      activityType: item.categorie || '',
      restaurantType: '',
      restaurantCuisine: '',
      travelType: '',
    });
  }

  for (const item of itemsCache.get('restaurants') ?? []) {
    if (!hasMapCoordinates(item)) continue;
    markers.push({
      categoryId: 'restaurants',
      id: item.id,
      title: item.nom || 'Sans titre',
      coordinates: [item.longitude, item.latitude],
      done: getItemDoneState(item),
      limitedDuration: false,
      travelId: item.travelId || '',
      tags: normalizeItemTags(item.tags),
      activityType: '',
      restaurantType: item.type || '',
      restaurantCuisine: item.cuisine || '',
      travelType: '',
    });
  }

  for (const item of itemsCache.get('travels') ?? []) {
    if (!hasMapCoordinates(item)) continue;
    markers.push({
      categoryId: 'travels',
      id: item.id,
      title: item.localisation || 'Sans titre',
      coordinates: [item.longitude, item.latitude],
      done: getItemDoneState(item),
      limitedDuration: false,
      activityType: '',
      restaurantType: '',
      restaurantCuisine: '',
      travelType: item.type || '',
    });
  }

  return markers;
}

function hasMapCoordinates(item) {
  return item?.latitude != null && item?.longitude != null;
}

export function getMapMarkersFromCache() {
  if (mapMarkersCache && mapMarkersBuiltVersion === mapMarkersCacheVersion) {
    return mapMarkersCache;
  }

  mapMarkersCache = buildMapMarkersFromCache();
  mapMarkersBuiltVersion = mapMarkersCacheVersion;
  return mapMarkersCache;
}

function getItemDoneState(item) {
  return Boolean(item?.done ?? item?.fait);
}

export function formatPlaceDistanceKm(distanceKm) {
  if (!Number.isFinite(distanceKm)) return '';
  if (distanceKm < 1) return `${Math.max(1, Math.round(distanceKm * 1000))} m`;
  if (distanceKm < 10) return `${distanceKm.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(distanceKm)} km`;
}

export function getNearestMapPlacesFromCache(max = 4, originLngLat = null, {
  includeTravelLinked = false,
} = {}) {
  if (!Array.isArray(originLngLat) || originLngLat.length !== 2) return [];

  return getMapMarkersFromCache()
    .filter((marker) => {
      if (includeTravelLinked) return true;
      return shouldShowInGlobalCategoryList({ travelId: marker.travelId }, marker.categoryId);
    })
    .map((marker) => {
      const item = findCachedItemById(marker.categoryId, marker.id);
      const distanceKm = getStraightLineDistanceKm(originLngLat, marker.coordinates);

      return {
        categoryId: marker.categoryId,
        item: item ?? { id: marker.id },
        title: marker.title,
        location: getItemLocationLabel(marker.categoryId, item),
        distanceKm,
        distanceLabel: formatPlaceDistanceKm(distanceKm),
        done: getItemDoneState(item),
        coordinates: marker.coordinates,
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, max);
}

/**
 * Compte les lieux géolocalisés.
 * Par défaut : locaux + pins voyages (liés exclus, aligné carte hors mode voyage).
 * `includeTravelLinked` : aussi restos / activités rattachés à un voyage (accueil « Autour de nous »).
 */
export function countGeolocatedPlacesFromCache({ includeTravelLinked = false } = {}) {
  return MAP_MARKER_SOURCES.reduce((sum, { collection }) => {
    const count = (itemsCache.get(collection) ?? []).filter((item) => {
      if (!hasMapCoordinates(item)) return false;
      if (
        !includeTravelLinked
        && (collection === 'activities' || collection === 'restaurants')
      ) {
        return shouldShowInGlobalCategoryList(item, collection);
      }
      return true;
    }).length;
    return sum + count;
  }, 0);
}

export function getWeekItemsCountFromCache(collectionNames) {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  weekAgo.setHours(0, 0, 0, 0);
  const since = weekAgo.getTime();

  return collectionNames.reduce((sum, name) => {
    const items = itemsCache.get(name) ?? [];
    return sum + items.filter((item) => getItemCreatedAtMs(item) >= since).length;
  }, 0);
}

export async function ensureItems(collectionName, { force = false } = {}) {
  if (!force && itemsCache.has(collectionName)) {
    return itemsCache.get(collectionName);
  }

  const items = await fetchAllItems(collectionName);
  itemsCache.set(collectionName, items);
  if (['activities', 'restaurants', 'travels'].includes(collectionName)) {
    invalidateMapMarkersCache();
  }
  return items;
}

export async function refreshCollection(collectionName) {
  return ensureItems(collectionName, { force: true });
}

export function patchCachedItem(collectionName, itemId, partial) {
  const items = itemsCache.get(collectionName);
  if (!items || !itemId) return false;

  const index = items.findIndex((item) => item.id === itemId);
  if (index < 0) return false;

  const sanitized = { ...partial };
  delete sanitized.createdBy;
  delete sanitized.userId;
  delete sanitized.createdAt;

  items[index] = {
    ...items[index],
    ...sanitized,
    updatedAt: sanitized.updatedAt ?? Timestamp.now(),
  };
  if (['activities', 'restaurants', 'travels'].includes(collectionName)) {
    invalidateMapMarkersCache();
  }
  return true;
}

export function removeCachedItem(collectionName, itemId) {
  if (!itemsCache.has(collectionName) || !itemId) return false;

  const next = itemsCache.get(collectionName).filter((item) => item.id !== itemId);
  itemsCache.set(collectionName, next);
  if (['activities', 'restaurants', 'travels'].includes(collectionName)) {
    invalidateMapMarkersCache();
  }
  return true;
}

export function upsertCachedItem(collectionName, item) {
  if (!item?.id) return false;

  const items = itemsCache.get(collectionName) ?? [];
  const index = items.findIndex((entry) => entry.id === item.id);

  if (index >= 0) {
    items[index] = { ...items[index], ...item };
  } else {
    items.unshift(item);
  }

  itemsCache.set(collectionName, items);
  if (['activities', 'restaurants', 'travels'].includes(collectionName)) {
    invalidateMapMarkersCache();
  }
  return true;
}
export function syncCachedItemWrite(collectionName, itemId, { deleted = false, patch = null, item = null } = {}) {
  if (deleted) return removeCachedItem(collectionName, itemId);
  if (item) return upsertCachedItem(collectionName, item);
  if (patch) return patchCachedItem(collectionName, itemId, patch);
  return false;
}

export function prefetchAppData() {
  if (prefetchPromise) return prefetchPromise;

  const tasks = [
    initSpaceSettings(),
    ...PRIMARY_COLLECTIONS.map((collection) => ensureItems(collection)),
    ...PRIMARY_PICK_SCOPES.map((scope) => loadDailyPicks(scope)),
  ];

  const total = tasks.length;
  let completed = 0;

  const tracked = tasks.map((task) =>
    Promise.resolve(task).finally(() => {
      completed += 1;
      emitPrefetchProgress(completed, total);
    }),
  );

  prefetchPromise = Promise.all(tracked)
    .then(() => {
      markCacheFresh();
      scheduleSecondaryPrefetch();
    })
    .catch((err) => {
      prefetchPromise = null;
      throw err;
    });

  return prefetchPromise;
}

export function ensurePrefetch() {
  return prefetchAppData();
}

/** Toutes les collections géolocalisables (dont voyages) avant la carte. */
export async function ensureMapDataReady() {
  await ensurePrefetch();
  await startSecondaryPrefetch();
}

export function isPrefetchComplete() {
  return PRIMARY_COLLECTIONS.every((collection) => itemsCache.has(collection));
}

export function isFullPrefetchComplete() {
  return ITEM_COLLECTIONS.every((collection) => itemsCache.has(collection));
}

export function clearAppDataCache() {
  itemsCache.clear();
  invalidateMapMarkersCache();
  prefetchPromise = null;
  secondaryPrefetchPromise = null;
  backgroundRefreshPromise = null;
  cacheLoadedAt = 0;
  lastRefreshStartedAt = 0;
  resetDailyPicksLoadState();
  clearSpaceSettingsCache();
}

/** Recharge toutes les collections et pioches depuis Firestore. */
export function refreshAppData() {
  lastRefreshStartedAt = Date.now();
  backgroundRefreshPromise = runBackgroundRefresh()
    .catch((err) => {
      console.warn('refreshAppData:', err.message);
      throw err;
    })
    .finally(() => {
      backgroundRefreshPromise = null;
    });

  return backgroundRefreshPromise;
}
