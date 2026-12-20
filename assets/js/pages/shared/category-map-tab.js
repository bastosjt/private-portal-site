import { findCachedItemById, formatPlaceDistanceKm } from '../../data/appDataCache.js?v=159';
import { isTravelLinkedItem } from '../../lib/travel-link.js?v=159';
import { escapeHtml } from '../../lib/escape-html.js?v=159';
import { getStraightLineDistanceKm } from '../../lib/geo-utils.js?v=159';
import { ensureMapLibre, getMapLibre, revealMapCanvasWhenIdle, waitForContainerSize } from '../../lib/map-bootstrap.js?v=164';
import { getOurSpaceMapStyle } from '../carte/map-style.js?v=159';
import { bindMapMarkerImageFallback } from '../carte/map-marker-images.js?v=159';
import {
  fitMapToLocalArea,
  fitMapToVisibleMarkers,
  getDisplayedMarkers,
  MAP_FALLBACK_CENTER,
  refreshMapMarkers,
  releaseInteractivePinEntrance,
  setMapLayerVisible,
  setMapMarkerClickHandler,
  setMapMarkerFilters,
  setSelectedMapMarker,
} from '../carte/map-markers.js?v=164';
import {
  clearMapUserLocationLayer,
  destroyMapUserLocationLayer,
  syncMapUserLocationLayer,
} from '../carte/map-user-location.js?v=159';
import {
  getGeolocationUserMessage,
  getUserLocationLngLat,
  isUserLocationEnabled,
  onUserLocationChange,
  requestUserLocationUpdate,
} from '../../lib/user-location.js?v=159';
import { ensureMapTilesPrewarmed, warmMapForApp } from '../carte/map-warmup.js?v=164';

const MAP_PADDING = { top: 48, bottom: 64, left: 40, right: 40 };
const MARKER_FOCUS_ZOOM = 15;

const PLACE_DISTANCE_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="3 11 22 2 13 21 11 13 3 11"/>
  </svg>
`;

function renderMapPlaceDistanceBadge(distanceLabel) {
  return `
    <span class="act-list-status url-import-preview__price-badge act-category-map-place-distance">
      ${PLACE_DISTANCE_ICON}
      ${escapeHtml(distanceLabel)}
    </span>
  `;
}

function resetGlobalMapState(categoryId) {
  setMapMarkerFilters({
    status: 'all',
    activityType: [],
    restaurantType: [],
    restaurantCuisine: [],
    travelType: [],
  });
  setMapLayerVisible(null, 'activities', true);
  setMapLayerVisible(null, 'restaurants', true);
  setMapLayerVisible(null, 'travels', true);
  setMapMarkerClickHandler(null);
  void categoryId;
}

export function createCategoryMapTab({
  categoryId,
  canvasId,
  emptyId,
  placesListId = null,
  placesScrollId = null,
  controlsId = null,
  accent,
  emptyHint = 'Ajoutez une adresse géolocalisée pour l\'afficher ici.',
  mapListFilters = (state) => ({ status: state.status }),
  itemIdAttr = 'data-item-id',
  renderPlaceIcon = () => '',
  getPlaceTitle = (item) => item?.nom || 'Sans titre',
  getPlaceLocation = () => '',
  onMarkerClick,
}) {
  let map = null;
  let resizeObserver = null;
  let stopLocationListener = null;
  let controlsAbort = null;
  let placesAbort = null;
  let initToken = 0;
  let mounted = false;
  let shouldAutoFit = true;
  let selectedItemId = null;
  let cancelMapReveal = null;

  function getMapBody() {
    return document.getElementById(canvasId)?.closest('.act-category-map-body') || null;
  }

  function getVisibleMarkers() {
    return getDisplayedMarkers().filter((marker) => {
      if (marker.categoryId !== categoryId) return false;
      if ((categoryId === 'activities' || categoryId === 'restaurants') && isTravelLinkedItem({ travelId: marker.travelId })) {
        return false;
      }
      return true;
    });
  }

  function getDistanceOrigin() {
    return getUserLocationLngLat() || map?.getCenter()?.toArray() || MAP_FALLBACK_CENTER;
  }

  function getSortedPlaces() {
    const origin = getDistanceOrigin();
    return getVisibleMarkers()
      .map((marker) => {
        const item = findCachedItemById(categoryId, marker.id);
        const distanceKm = getStraightLineDistanceKm(origin, marker.coordinates);
        return { marker, item, distanceKm };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  function applyLayerVisibility() {
    setMapLayerVisible(map, 'activities', categoryId === 'activities', { animate: true });
    setMapLayerVisible(map, 'restaurants', categoryId === 'restaurants', { animate: true });
    setMapLayerVisible(map, 'travels', categoryId === 'travels', { animate: true });
  }

  function applyFilters(filterState) {
    const next = mapListFilters(filterState);
    setMapMarkerFilters({
      status: next.status ?? 'all',
      activityType: next.activityType ?? [],
      restaurantType: next.restaurantType ?? [],
      restaurantCuisine: next.restaurantCuisine ?? [],
      travelType: next.travelType ?? [],
    }, map, { animate: true });
    applyLayerVisibility();
  }

  function syncUserLocation() {
    if (!map?.isStyleLoaded()) return;
    const lngLat = isUserLocationEnabled() ? getUserLocationLngLat() : null;
    if (lngLat) syncMapUserLocationLayer(map, lngLat, { accent });
    else clearMapUserLocationLayer(map);
  }

  function fitCategoryMap({ force = false } = {}) {
    if (!map || (!shouldAutoFit && !force)) return;

    const fitted = fitMapToVisibleMarkers(map, {
      padding: MAP_PADDING,
      maxZoom: 14,
      duration: force ? 700 : 0,
      userLocation: getUserLocationLngLat(),
    });

    if (!fitted) {
      fitMapToLocalArea(map, {
        center: getUserLocationLngLat() || MAP_FALLBACK_CENTER,
        padding: MAP_PADDING,
        maxZoom: 13,
        duration: force ? 700 : 0,
      });
    }
  }

  function focusMarker(marker, { animate = true } = {}) {
    if (!map || !marker) return;
    selectedItemId = marker.id;
    setSelectedMapMarker(map, { categoryId, itemId: marker.id });
    map.flyTo({
      center: marker.coordinates,
      zoom: Math.max(map.getZoom(), MARKER_FOCUS_ZOOM),
      duration: animate ? 700 : 0,
      essential: true,
    });
    renderPlacesList();
  }

  function updateUi(filterState) {
    const emptyEl = document.getElementById(emptyId);
    const canvasEl = document.getElementById(canvasId);
    const placesEl = placesListId ? document.getElementById(placesListId) : null;
    const placesScrollEl = placesScrollId ? document.getElementById(placesScrollId) : null;
    const controlsEl = controlsId ? document.getElementById(controlsId) : null;
    const count = getVisibleMarkers().length;
    const hasMarkers = count > 0;
    const filtersActive = filterState?.status !== 'all'
      || Object.entries(filterState || {}).some(([key, value]) => (
        key !== 'sort' && key !== 'status' && Array.isArray(value) && value.length > 0
      ));

    canvasEl?.classList.toggle('hidden', !hasMarkers);
    canvasEl?.toggleAttribute('hidden', !hasMarkers);
    canvasEl?.closest('.act-category-map-body')?.classList.toggle('is-map-empty', !hasMarkers);
    emptyEl?.classList.toggle('hidden', hasMarkers);
    emptyEl?.toggleAttribute('hidden', hasMarkers);
    controlsEl?.classList.toggle('hidden', !hasMarkers);
    controlsEl?.toggleAttribute('hidden', !hasMarkers);
    placesScrollEl?.classList.toggle('hidden', !hasMarkers);
    placesScrollEl?.toggleAttribute('hidden', !hasMarkers);

    if (emptyEl) {
      const titleEl = emptyEl.querySelector('.act-map-placeholder-title');
      const textEl = emptyEl.querySelector('.act-map-placeholder-text');

      if (titleEl) {
        titleEl.textContent = filtersActive
          ? 'Aucun résultat sur la carte'
          : 'Aucune adresse géolocalisée';
      }
      if (textEl) {
        textEl.textContent = filtersActive
          ? 'Essayez d\'autres filtres ou repassez en liste.'
          : emptyHint;
      }
    }
  }

  function renderPlacesList() {
    if (!placesListId) return;

    const placesEl = document.getElementById(placesListId);
    if (!placesEl) return;

    const places = getSortedPlaces();
    if (!places.length) {
      placesEl.innerHTML = '';
      return;
    }

    if (selectedItemId && !places.some(({ marker }) => marker.id === selectedItemId)) {
      selectedItemId = null;
      setSelectedMapMarker(map, null);
    }

    placesEl.innerHTML = places.map(({ marker, item, distanceKm }) => {
      const title = escapeHtml(getPlaceTitle(item || { id: marker.id }));
      const location = escapeHtml(getPlaceLocation(item || {}));
      const distanceLabel = formatPlaceDistanceKm(distanceKm);
      const isSelected = selectedItemId === marker.id;

      return `
        <li>
          <button
            type="button"
            class="act-category-map-place${isSelected ? ' is-selected' : ''}"
            ${itemIdAttr}="${escapeHtml(marker.id)}"
            aria-pressed="${isSelected ? 'true' : 'false'}"
          >
            <span class="cat-panel-icon url-import-preview__price-badge" aria-hidden="true">${renderPlaceIcon(item || {})}</span>
            <span class="act-category-map-place-copy">
              <span class="act-category-map-place-title">${title}</span>
              ${location ? `<span class="act-category-map-place-loc">${location}</span>` : ''}
            </span>
            ${distanceLabel ? renderMapPlaceDistanceBadge(distanceLabel) : ''}
          </button>
        </li>
      `;
    }).join('');
  }

  function bindPlacesList() {
    if (!placesListId) return;

    placesAbort?.abort();
    const placesEl = document.getElementById(placesListId);
    if (!placesEl) return;

    placesAbort = new AbortController();
    placesEl.addEventListener('click', (event) => {
      const btn = event.target.closest('.act-category-map-place');
      if (!btn || !placesEl.contains(btn)) return;

      const itemId = btn.getAttribute(itemIdAttr);
      const marker = getVisibleMarkers().find((entry) => entry.id === itemId);
      if (!marker) return;

      focusMarker(marker);
      onMarkerClick?.({ categoryId, itemId });
    }, { signal: placesAbort.signal });
  }

  function bindControls() {
    if (!controlsId) return;

    controlsAbort?.abort();
    const controlsEl = document.getElementById(controlsId);
    if (!controlsEl) return;

    controlsAbort = new AbortController();
    const { signal } = controlsAbort;

    controlsEl.querySelector('[data-map-action="fit-all"]')?.addEventListener('click', () => {
      shouldAutoFit = true;
      fitCategoryMap({ force: true });
    }, { signal });

    controlsEl.querySelector('[data-map-action="locate"]')?.addEventListener('click', async () => {
      const locateBtn = controlsEl.querySelector('[data-map-action="locate"]');
      if (!isUserLocationEnabled()) return;

      locateBtn?.classList.add('is-loading');
      locateBtn?.setAttribute('aria-busy', 'true');

      try {
        const lngLat = await requestUserLocationUpdate();
        if (!lngLat) throw Object.assign(new Error('unavailable'), { code: 2 });
        syncUserLocation();
        shouldAutoFit = true;
        fitMapToLocalArea(map, {
          center: lngLat,
          padding: MAP_PADDING,
          maxZoom: 13,
          duration: 700,
        });
      } catch (error) {
        console.warn('category-map-tab locate:', getGeolocationUserMessage(error));
      } finally {
        locateBtn?.classList.remove('is-loading');
        locateBtn?.setAttribute('aria-busy', 'false');
      }
    }, { signal });
  }

  function markUserAdjustedView() {
    shouldAutoFit = false;
  }

  function refreshMapView(filterState, { refit = false } = {}) {
    if (!map) return;
    applyFilters(filterState);
    setMapMarkerClickHandler(({ categoryId: markerCategoryId, itemId }) => {
      if (markerCategoryId !== categoryId) return;
      const marker = getVisibleMarkers().find((entry) => entry.id === itemId);
      if (marker) focusMarker(marker, { animate: true });
      onMarkerClick?.({ categoryId: markerCategoryId, itemId });
    });
    refreshMapMarkers(map, {
      onUpdated: () => {
        syncUserLocation();
        if (refit || shouldAutoFit) fitCategoryMap({ force: refit });
        renderPlacesList();
        updateUi(filterState);
      },
    });
  }

  async function mount(filterState, token) {
    const container = document.getElementById(canvasId);
    if (!container || token !== initToken) return;

    const maplibregl = await ensureMapLibre();
    if (!maplibregl || token !== initToken || !document.getElementById(canvasId)) return;

    await waitForContainerSize(container);
    if (token !== initToken || !document.getElementById(canvasId)) return;

    await ensureMapTilesPrewarmed();
    if (token !== initToken || !document.getElementById(canvasId)) return;
    void warmMapForApp();

    const mapBody = getMapBody();
    mapBody?.classList.remove('is-map-ready');
    mapBody?.classList.add('is-map-loading');

    map = new maplibregl.Map({
      container,
      style: getOurSpaceMapStyle(),
      center: getUserLocationLngLat() || MAP_FALLBACK_CENTER,
      zoom: 11,
      minZoom: 3,
      maxZoom: 19,
      fadeDuration: 0,
      attributionControl: false,
      pitch: 0,
      bearing: 0,
      dragRotate: true,
      pitchWithRotate: false,
      touchPitch: false,
      touchRotate: true,
    });

    bindMapMarkerImageFallback(map);
    bindControls();
    bindPlacesList();
    mounted = true;
    shouldAutoFit = true;

    map.on('load', () => {
      if (token !== initToken || !map) return;
      map.resize();
      refreshMapView(filterState, { refit: true });
      cancelMapReveal?.();
      cancelMapReveal = revealMapCanvasWhenIdle(map, mapBody || container, {
        onReveal: () => releaseInteractivePinEntrance(map),
      });
    });

    map.on('dragstart', markUserAdjustedView);
    map.on('zoomstart', markUserAdjustedView);

    resizeObserver = new ResizeObserver(() => {
      map?.resize();
    });
    resizeObserver.observe(container);

    stopLocationListener = onUserLocationChange(() => {
      if (!map?.isStyleLoaded()) return;
      syncUserLocation();
      renderPlacesList();
      if (shouldAutoFit) fitCategoryMap();
    });
  }

  return {
    init(filterState) {
      if (mounted && map) {
        map.resize();
        refreshMapView(filterState);
        return;
      }

      initToken += 1;
      const token = initToken;
      mount(filterState, token).catch((error) => {
        console.warn('category-map-tab init:', error.message);
      });
    },

    sync(filterState) {
      if (!mounted || !map) return;
      refreshMapView(filterState);
    },

    resize() {
      map?.resize();
    },

    destroy() {
      initToken += 1;
      cancelMapReveal?.();
      cancelMapReveal = null;
      const mapBody = getMapBody();
      stopLocationListener?.();
      stopLocationListener = null;
      controlsAbort?.abort();
      controlsAbort = null;
      placesAbort?.abort();
      placesAbort = null;
      resizeObserver?.disconnect();
      resizeObserver = null;
      selectedItemId = null;
      shouldAutoFit = true;
      if (map) {
        destroyMapUserLocationLayer(map);
        map.remove();
      }
      mapBody?.classList.remove('is-map-loading', 'is-map-ready', 'is-map-empty');
      map = null;
      mounted = false;
      resetGlobalMapState(categoryId);
    },
  };
}
