import { updateItem } from '../firebase/firestore.js?v=159';
import { findCachedItemById, patchCachedItem } from '../data/appDataCache.js?v=160';
import { devWarn } from './dev-log.js?v=159';
import { trackApiRequest } from './api-usage-tracker.js?v=160';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';
const USER_AGENT = 'OurSpacePrivatePortal/1.0';
const MAX_RING_POINTS = 80;

const boundaryCache = new Map();
const inflight = new Map();
let nominatimQueue = Promise.resolve();
let lastNominatimFetchAt = 0;
const NOMINATIM_MIN_INTERVAL_MS = 1100;

function enqueueNominatimFetch(task) {
  const run = nominatimQueue.then(async () => {
    const waitMs = Math.max(0, NOMINATIM_MIN_INTERVAL_MS - (Date.now() - lastNominatimFetchAt));
    if (waitMs > 0) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, waitMs);
      });
    }
    lastNominatimFetchAt = Date.now();
    return task();
  });

  nominatimQueue = run.catch(() => {});
  return run;
}

export function cacheKey({ lat, lng, label }) {
  return `${Number(lat).toFixed(3)},${Number(lng).toFixed(3)}:${String(label || '').trim().toLowerCase()}`;
}

function roundCoord(value) {
  return Math.round(Number(value) * 10000) / 10000;
}

function roundPair(pair) {
  if (!Array.isArray(pair) || pair.length < 2) return pair;
  return [roundCoord(pair[0]), roundCoord(pair[1])];
}

function downsampleRing(ring, maxPoints = MAX_RING_POINTS) {
  if (!Array.isArray(ring) || ring.length < 4) return ring;
  const closed = ring.map(roundPair);
  if (closed.length <= maxPoints) return closed;

  const innerLength = closed.length - 1;
  const step = innerLength / (maxPoints - 1);
  const out = [];
  for (let i = 0; i < maxPoints - 1; i += 1) {
    out.push(closed[Math.round(i * step)]);
  }
  out.push(out[0]);
  return out;
}

function simplifyGeometry(geometry) {
  if (!geometry?.type) return null;

  if (geometry.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: (geometry.coordinates || []).map((ring) => downsampleRing(ring)),
    };
  }

  if (geometry.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: (geometry.coordinates || []).map((polygon) => (
        (polygon || []).map((ring) => downsampleRing(ring))
      )),
    };
  }

  return null;
}

function normalizeGeometry(geometry) {
  return simplifyGeometry(geometry);
}

function bboxToPolygon([south, north, west, east]) {
  const s = Number(south);
  const n = Number(north);
  const w = Number(west);
  const e = Number(east);
  if (![s, n, w, e].every(Number.isFinite)) return null;

  return simplifyGeometry({
    type: 'Polygon',
    coordinates: [[
      [w, s],
      [e, s],
      [e, n],
      [w, n],
      [w, s],
    ]],
  });
}

export function createCirclePolygon(centerLngLat, radiusKm = 8, steps = 64) {
  const [lng, lat] = centerLngLat;
  const coords = [];
  const latRad = (lat * Math.PI) / 180;
  const lngScale = Math.cos(latRad) || 1;

  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const dx = radiusKm * Math.cos(angle);
    const dy = radiusKm * Math.sin(angle);
    coords.push([
      lng + (dx / (111.32 * lngScale)),
      lat + (dy / 111.32),
    ]);
  }

  return { type: 'Polygon', coordinates: [coords] };
}

async function fetchNominatimJson(url, signal) {
  return enqueueNominatimFetch(async () => {
    const response = await fetch(url, {
      signal,
      headers: {
        'Accept-Language': 'fr',
        'User-Agent': USER_AGENT,
      },
    });
    if (!response.ok) throw new Error(`Nominatim ${response.status}`);

    trackApiRequest('nominatim');

    return response.json();
  });
}

function geometryFromNominatimResult(result) {
  const geometry = normalizeGeometry(result?.geojson);
  if (geometry) return geometry;
  if (Array.isArray(result?.boundingbox)) return bboxToPolygon(result.boundingbox);
  return null;
}

async function fetchBoundaryFromReverse(lat, lng, signal) {
  const url = new URL(NOMINATIM_REVERSE_URL);
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('format', 'json');
  url.searchParams.set('polygon_geojson', '1');
  url.searchParams.set('zoom', '10');

  const result = await fetchNominatimJson(url, signal);
  return geometryFromNominatimResult(result);
}

async function fetchBoundaryFromSearch(label, signal) {
  const query = String(label || '').split(',')[0].trim();
  if (!query) return null;

  const url = new URL(NOMINATIM_URL);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('polygon_geojson', '1');
  url.searchParams.set('limit', '1');
  url.searchParams.set('featureType', 'city,settlement');

  const results = await fetchNominatimJson(url, signal);
  return geometryFromNominatimResult(Array.isArray(results) ? results[0] : null);
}

function parseStoredGeometry(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      return normalizeGeometry(JSON.parse(value));
    } catch {
      return null;
    }
  }
  return normalizeGeometry(value);
}

function readStoredGeometry(travelId, key) {
  if (!travelId) return null;
  const travel = findCachedItemById('travels', travelId);
  if (!travel?.placeBoundary) return null;
  if (travel.placeBoundaryKey && travel.placeBoundaryKey !== key) return null;
  return parseStoredGeometry(travel.placeBoundary);
}

function persistPlaceBoundary(travelId, key, geometry) {
  if (!travelId || !geometry) return;

  // Firestore refuse les tableaux imbriqués : le GeoJSON part en texte.
  const payload = {
    placeBoundaryKey: key,
    placeBoundary: JSON.stringify(geometry),
  };

  void updateItem('travels', travelId, payload)
    .then(() => {
      patchCachedItem('travels', travelId, payload);
    })
    .catch((err) => {
      devWarn('place boundary persist:', travelId, err);
    });
}

async function resolveBoundary({ label, lat, lng, travelId, signal }, key) {
  const stored = readStoredGeometry(travelId, key);
  if (stored) {
    boundaryCache.set(key, stored);
    return stored;
  }

  let geometry = null;
  let fromNominatim = false;

  try {
    geometry = await fetchBoundaryFromReverse(lat, lng, signal);
    if (!geometry) geometry = await fetchBoundaryFromSearch(label, signal);
    fromNominatim = Boolean(geometry);
  } catch (err) {
    if (err.name !== 'AbortError') {
      devWarn('getPlaceBoundary:', err.message);
    }
  }

  if (!geometry) {
    geometry = createCirclePolygon([lng, lat], 8);
  }

  boundaryCache.set(key, geometry);
  if (fromNominatim) persistPlaceBoundary(travelId, key, geometry);
  return geometry;
}

export async function getPlaceBoundary({ label, lat, lng, travelId, signal } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const key = cacheKey({ lat, lng, label });
  if (boundaryCache.has(key)) return boundaryCache.get(key);

  const stored = readStoredGeometry(travelId, key);
  if (stored) {
    boundaryCache.set(key, stored);
    return stored;
  }

  const pending = inflight.get(key);
  if (pending) return pending;

  const promise = resolveBoundary({ label, lat, lng, travelId, signal }, key);
  inflight.set(key, promise);
  try {
    return await promise;
  } finally {
    inflight.delete(key);
  }
}

export function prefetchPlaceBoundaries(entries = []) {
  for (const entry of entries) {
    void getPlaceBoundary(entry);
  }
}

export function resetPlaceBoundaryCache() {
  boundaryCache.clear();
  inflight.clear();
}
