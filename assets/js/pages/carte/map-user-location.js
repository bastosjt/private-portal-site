import { MAP_ACCENT } from '../../config.js?v=159';

const SOURCE_ID = 'user-location';
const PULSE_LAYER_ID = 'user-location-pulse';
const HALO_LAYER_ID = 'user-location-halo';
const DOT_LAYER_ID = 'user-location-dot';

export const USER_LOCATION_PULSE_DURATION_MS = 2600;
export const USER_LOCATION_PULSE_RADIUS = { min: 0, max: 28 };

const DOT_RADIUS = 6.5;
const HALO_RADIUS = 12;

const pulseState = new WeakMap();

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function easeOutPulse(progress) {
  return 1 - ((1 - progress) ** 3);
}

function pulseOpacity(progress) {
  const fadeInEnd = 0.16;
  if (progress <= fadeInEnd) {
    return (progress / fadeInEnd) * 0.72;
  }
  return (1 - ((progress - fadeInEnd) / (1 - fadeInEnd))) * 0.72;
}

function stopPulse(map) {
  const state = pulseState.get(map);
  if (!state) return;
  if (state.frame != null) cancelAnimationFrame(state.frame);
  pulseState.delete(map);
}

function setPulsePaint(map, radius, opacity) {
  if (!map?.getLayer(PULSE_LAYER_ID)) return;
  map.setPaintProperty(PULSE_LAYER_ID, 'circle-radius', radius);
  map.setPaintProperty(PULSE_LAYER_ID, 'circle-stroke-opacity', opacity);
}

function tickPulse(map) {
  if (!map?.getLayer(PULSE_LAYER_ID)) {
    stopPulse(map);
    return;
  }

  if (prefersReducedMotion()) {
    setPulsePaint(map, USER_LOCATION_PULSE_RADIUS.min, 0);
    stopPulse(map);
    return;
  }

  let state = pulseState.get(map);
  if (!state) {
    state = { startedAt: performance.now(), frame: null };
    pulseState.set(map, state);
  }

  const elapsed = (performance.now() - state.startedAt) % USER_LOCATION_PULSE_DURATION_MS;
  const progress = elapsed / USER_LOCATION_PULSE_DURATION_MS;
  const eased = easeOutPulse(progress);
  const { min, max } = USER_LOCATION_PULSE_RADIUS;
  const radius = min + (max - min) * eased;
  const opacity = pulseOpacity(progress);

  setPulsePaint(map, radius, opacity);
  state.frame = requestAnimationFrame(() => tickPulse(map));
}

function startPulse(map) {
  if (prefersReducedMotion()) {
    setPulsePaint(map, USER_LOCATION_PULSE_RADIUS.min, 0);
    stopPulse(map);
    return;
  }

  const state = pulseState.get(map);
  if (state?.frame != null) return;

  if (!pulseState.has(map)) {
    pulseState.set(map, { startedAt: performance.now(), frame: null });
  } else {
    pulseState.get(map).startedAt = performance.now();
  }

  tickPulse(map);
}

function addCircleLayer(map, layer, beforeId) {
  if (map.getLayer(layer.id)) return;
  if (beforeId && map.getLayer(beforeId)) map.addLayer(layer, beforeId);
  else map.addLayer(layer);
}

function ensureUserLocationLayers(map, accent) {
  if (!map.getSource(SOURCE_ID)) {
    map.addSource(SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }

  addCircleLayer(map, {
    id: PULSE_LAYER_ID,
    type: 'circle',
    source: SOURCE_ID,
    paint: {
      'circle-radius': USER_LOCATION_PULSE_RADIUS.min,
      'circle-color': accent,
      'circle-opacity': 0,
      'circle-stroke-width': 2,
      'circle-stroke-color': accent,
      'circle-stroke-opacity': 0,
      'circle-pitch-alignment': 'viewport',
      'circle-pitch-scale': 'viewport',
    },
  }, HALO_LAYER_ID);

  addCircleLayer(map, {
    id: HALO_LAYER_ID,
    type: 'circle',
    source: SOURCE_ID,
    paint: {
      'circle-radius': HALO_RADIUS,
      'circle-color': accent,
      'circle-opacity': 0.22,
      'circle-blur': 0.08,
      'circle-pitch-alignment': 'viewport',
      'circle-pitch-scale': 'viewport',
    },
  }, DOT_LAYER_ID);

  addCircleLayer(map, {
    id: DOT_LAYER_ID,
    type: 'circle',
    source: SOURCE_ID,
    paint: {
      'circle-radius': DOT_RADIUS,
      'circle-color': accent,
      'circle-stroke-width': 2.5,
      'circle-stroke-color': '#ffffff',
      'circle-pitch-alignment': 'viewport',
      'circle-pitch-scale': 'viewport',
    },
  });

  map.setPaintProperty(PULSE_LAYER_ID, 'circle-stroke-color', accent);
  map.setPaintProperty(HALO_LAYER_ID, 'circle-color', accent);
  map.setPaintProperty(DOT_LAYER_ID, 'circle-color', accent);
}

function applyUserLocation(map, lngLat, accent) {
  ensureUserLocationLayers(map, accent);
  map.getSource(SOURCE_ID).setData({
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      geometry: { type: 'Point', coordinates: lngLat },
    }],
  });
  startPulse(map);
}

export function syncMapUserLocationLayer(map, lngLat, { accent = MAP_ACCENT } = {}) {
  if (!map) return;

  if (!lngLat) {
    clearMapUserLocationLayer(map);
    return;
  }

  if (!map.isStyleLoaded()) {
    map.once('load', () => applyUserLocation(map, lngLat, accent));
    return;
  }

  applyUserLocation(map, lngLat, accent);
}

export function clearMapUserLocationLayer(map) {
  stopPulse(map);
  if (!map?.isStyleLoaded()) return;
  if (map.getSource(SOURCE_ID)) {
    map.getSource(SOURCE_ID).setData({ type: 'FeatureCollection', features: [] });
  }
}

export function destroyMapUserLocationLayer(map) {
  stopPulse(map);
}
