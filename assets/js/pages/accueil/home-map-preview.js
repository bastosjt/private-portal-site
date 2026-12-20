import { MAP_ACCENT } from '../../config.js?v=160';
import { getLngLatDeltaForRadiusKm } from '../../lib/geo-utils.js?v=159';
import { ensureMapLibre, getMapLibre, revealMapCanvasWhenIdle, waitForContainerSize } from '../../lib/map-bootstrap.js?v=164';
import { getOurSpaceMapStyle } from '../carte/map-style.js?v=159';
import { bindMapMarkerImageFallback } from '../carte/map-marker-images.js?v=159';
import {
  clearMapUserLocationLayer,
  destroyMapUserLocationLayer,
  syncMapUserLocationLayer,
} from '../carte/map-user-location.js?v=159';
import { warmMapForApp, ensureMapTilesPrewarmed } from '../carte/map-warmup.js?v=164';
import {
  MAP_FALLBACK_CENTER,
  MAP_LOCAL_RADIUS_KM,
  refreshMapMarkers,
  setIncludeTravelLinkedMarkers,
} from '../carte/map-markers.js?v=164';
import {
  getUserLocationLngLat,
  isUserLocationEnabled,
  onUserLocationChange,
} from '../../lib/user-location.js?v=159';

const PREVIEW_ZOOM = 14;
const PREVIEW_PADDING = { top: 14, bottom: 42, left: 14, right: 14 };

let previewMap = null;
let resizeObserver = null;
let stopLocationListener = null;
let cancelMapReveal = null;
let initToken = 0;
let mountStarted = false;

function getPreviewCenter() {
  return getUserLocationLngLat() || MAP_FALLBACK_CENTER;
}

function fitPreviewMap(map, { duration = 0 } = {}) {
  const maplibregl = window.maplibregl;
  if (!map || !maplibregl) return;

  const center = getPreviewCenter();
  const [lng, lat] = center;
  const { latDelta, lngDelta } = getLngLatDeltaForRadiusKm(lat, MAP_LOCAL_RADIUS_KM);
  const bounds = new maplibregl.LngLatBounds(
    [lng - lngDelta, lat - latDelta],
    [lng + lngDelta, lat + latDelta],
  );

  map.fitBounds(bounds, {
    padding: PREVIEW_PADDING,
    maxZoom: PREVIEW_ZOOM,
    duration,
    essential: true,
  });
}

function syncPreviewUserLocation(map) {
  const lngLat = isUserLocationEnabled() ? getUserLocationLngLat() : null;
  if (lngLat) {
    syncMapUserLocationLayer(map, lngLat, { accent: MAP_ACCENT });
    return;
  }
  clearMapUserLocationLayer(map);
}

export function isHomeMapPreviewActive() {
  return Boolean(previewMap) || mountStarted;
}

export function destroyHomeMapPreview() {
  initToken += 1;
  mountStarted = false;
  cancelMapReveal?.();
  cancelMapReveal = null;
  stopLocationListener?.();
  stopLocationListener = null;
  resizeObserver?.disconnect();
  resizeObserver = null;
  setIncludeTravelLinkedMarkers(null, false);
  if (previewMap) {
    destroyMapUserLocationLayer(previewMap);
    previewMap.remove();
  }
  previewMap = null;
  document.querySelector('.home-nearby-map-preview')?.classList.remove('is-map-loading', 'is-map-ready');
}

async function mountHomeMapPreview(token) {
  const container = document.getElementById('home-nearby-map-canvas');
  if (!container || token !== initToken) return;

  const maplibregl = await ensureMapLibre();
  if (!maplibregl || token !== initToken || !document.getElementById('home-nearby-map-canvas')) return;

  const previewRoot = container.closest('.home-nearby-map-preview');
  mountStarted = true;
  await waitForContainerSize(container);
  if (token !== initToken || !document.getElementById('home-nearby-map-canvas')) return;

  await ensureMapTilesPrewarmed();
  if (token !== initToken || !document.getElementById('home-nearby-map-canvas')) return;

  previewRoot?.classList.remove('is-map-ready');
  previewRoot?.classList.add('is-map-loading');

  previewMap = new maplibregl.Map({
    container,
    style: getOurSpaceMapStyle(),
    center: getPreviewCenter(),
    zoom: PREVIEW_ZOOM,
    minZoom: 3,
    maxZoom: 16,
    fadeDuration: 0,
    interactive: false,
    attributionControl: false,
    pitch: 0,
    bearing: 0,
    dragRotate: false,
    touchZoomRotate: false,
  });

  bindMapMarkerImageFallback(previewMap);

  previewMap.on('error', (event) => {
    console.warn('home-map-preview:', event.error?.message || event.error);
  });

  previewMap.on('load', () => {
    if (token !== initToken || !previewMap) return;

    previewMap.resize();
    fitPreviewMap(previewMap);
    syncPreviewUserLocation(previewMap);
    setIncludeTravelLinkedMarkers(previewMap, true);
    refreshMapMarkers(previewMap, {
      onUpdated: () => syncPreviewUserLocation(previewMap),
      travelZones: false,
    });
    cancelMapReveal?.();
    cancelMapReveal = revealMapCanvasWhenIdle(previewMap, previewRoot);
  void warmMapForApp();
  });

  resizeObserver = new ResizeObserver(() => {
    previewMap?.resize();
  });
  resizeObserver.observe(container);

  stopLocationListener = onUserLocationChange(() => {
    if (!previewMap?.isStyleLoaded()) return;
    const revealed = previewRoot?.classList.contains('is-map-ready');
    fitPreviewMap(previewMap, { duration: revealed ? 600 : 0 });
    syncPreviewUserLocation(previewMap);
  });
}

export function syncHomeMapPreview() {
  if (!previewMap) return;
  previewMap.resize();
  if (!previewMap.isStyleLoaded()) return;
  fitPreviewMap(previewMap);
  syncPreviewUserLocation(previewMap);
  refreshMapMarkers(previewMap, {
    onUpdated: () => syncPreviewUserLocation(previewMap),
    travelZones: false,
  });
}

export function initHomeMapPreview() {
  const container = document.getElementById('home-nearby-map-canvas');
  if (!container) return;

  destroyHomeMapPreview();
  const token = initToken;

  requestAnimationFrame(() => {
    mountHomeMapPreview(token).catch((error) => {
      console.warn('home-map-preview init:', error.message);
    });
  });
}
