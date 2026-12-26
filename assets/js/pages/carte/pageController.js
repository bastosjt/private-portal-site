import { clearMapPlaceHash, getMapPlaceFromHash, placeReturnHref } from '../../navigation/router.js?v=160';
import { devWarn } from '../../lib/dev-log.js?v=159';
import {
  ensureMapDataReady,
  findCachedItemById,
  getMapMarkersFromCache,
} from '../../data/appDataCache.js?v=160';
import { initCustomOptions } from '../../lib/custom-types.js?v=173';
import { getTravelLinkId, shouldShowInGlobalCategoryList } from '../../lib/travel-link.js?v=159';
import { setUserLocationEnabled } from '../../lib/user-location.js?v=160';
import {
  destroyInteractiveMap,
  focusMapOnUserLocation,
  getInteractiveMap,
  getLastUserLocation,
  initInteractiveMap,
  refreshInteractiveMap,
  showMapControlFeedback,
  syncMapLayerButtons,
  syncMapTravelModeButton,
} from './interactive-map.js?v=165';
import { ensureMapTilesPrewarmed } from './map-warmup.js?v=165';
import { destroyMapFilters, initMapFilters, onMapLayerToggled, updateMapFilterBadge } from './map-filters.js?v=165';
import { destroyMapSearch, initMapSearch } from './map-search.js?v=165';
import { nextFrame } from '../../lib/transitions.js?v=159';
import { setPageHeaderSub } from '../../ui/page-header.js?v=160';
import {
  clearSelectedMapMarker,
  getSelectedTravelId,
  isTravelModeActive,
  resetMapPageFit,
  setMapMarkerSelectionPrunedHandler,
  setSelectedMapMarker,
  tryInitialMapFit,
} from './map-markers.js?v=165';
import { isMapPinMoveActive, startMapPinMove, stopMapPinMove } from './map-pin-move.js?v=165';
import { initMapTravelModeControls } from './map-travel-mode.js?v=165';
import { destroyCategoryDetailModals, initCategoryDetailModals } from '../../ui/category-detail-registry.js?v=160';

const MAP_DETAIL_CATEGORIES = ['activities', 'restaurants', 'travels'];

const MARKER_FOCUS_ZOOM = 15;

let pageAbort = null;
let addItemModal = null;
let detailModals = {};
let mapReadyHandled = false;
let travelModeControls = null;
let travelFocusChipToken = 0;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function formatPlacesCount(count) {
  if (count <= 0) return '';
  return `${count} lieu${count > 1 ? 'x' : ''} géolocalisé${count > 1 ? 's' : ''}`;
}

/** Activités / restos selon le mode : locaux hors voyage, ou liés au voyage actif. */
function countMapContextPlaces() {
  const markers = getMapMarkersFromCache();

  if (isTravelModeActive()) {
    const travelId = getSelectedTravelId();
    if (!travelId) return 0;
    return markers.filter((marker) => (
      (marker.categoryId === 'activities' || marker.categoryId === 'restaurants')
      && getTravelLinkId({ travelId: marker.travelId }) === travelId
    )).length;
  }

  return markers.filter((marker) => (
    (marker.categoryId === 'activities' || marker.categoryId === 'restaurants')
    && shouldShowInGlobalCategoryList({ travelId: marker.travelId }, marker.categoryId)
  )).length;
}

function updateHeaderSub() {
  const placesCount = countMapContextPlaces();
  const placesLabel = formatPlacesCount(placesCount);

  if (isTravelModeActive()) {
    const travel = findCachedItemById('travels', getSelectedTravelId());
    const label = travel?.localisation?.trim() || travel?.pays?.trim();
    const modeLabel = label ? `Mode voyage - ${label}` : 'Mode voyage';
    void setPageHeaderSub(placesLabel ? `${modeLabel} · ${placesLabel}` : modeLabel, { animate: false });
    return;
  }

  void setPageHeaderSub(placesLabel || 'Activités, restaurants et voyages', { animate: false });
}

function syncTravelModeUi() {
  syncMapLayerButtons();
  syncMapTravelModeButton();
  syncMapTravelFocusChip();
  updateHeaderSub();
}

function syncMapTravelFocusChip() {
  const chip = document.getElementById('map-travel-focus-chip');
  const labelEl = document.getElementById('map-travel-focus-chip-label');
  if (!chip) return;

  const token = ++travelFocusChipToken;

  if (!isTravelModeActive()) {
    chip.classList.remove('is-visible');
    chip.setAttribute('aria-hidden', 'true');
    return;
  }

  const travel = findCachedItemById('travels', getSelectedTravelId());
  const label = travel?.localisation?.trim() || travel?.pays?.trim() || 'Voyage';
  if (labelEl) labelEl.textContent = label;
  chip.removeAttribute('aria-hidden');

  if (chip.classList.contains('is-visible')) return;

  if (prefersReducedMotion()) {
    chip.classList.add('is-visible');
    return;
  }

  void nextFrame().then(() => {
    if (token !== travelFocusChipToken) return;
    chip.classList.add('is-visible');
  });
}

function handleMapDataChanged() {
  updateHeaderSub();
  refreshInteractiveMap();
  updateMapFilterBadge();
}

function closeOpenMapDetail() {
  for (const modal of Object.values(detailModals)) {
    modal?.close?.();
  }
}

function openMapItemDetail(categoryId, itemId, { flyTo = true } = {}) {
  if (isMapPinMoveActive()) return false;

  const item = findCachedItemById(categoryId, itemId);
  const modal = detailModals[categoryId];
  const map = getInteractiveMap();

  if (!item || !modal) return false;

  setSelectedMapMarker(map, { categoryId, itemId });

  if (flyTo && map && item.longitude != null && item.latitude != null) {
    map.flyTo({
      center: [item.longitude, item.latitude],
      zoom: Math.max(map.getZoom(), MARKER_FOCUS_ZOOM),
      duration: 900,
      essential: true,
    });
  }

  modal.open(item);
  return true;
}

function createMapPinMoveHandlers(categoryId, itemId, { from = '' } = {}) {
  const returnToOrigin = () => {
    if (!from) return false;
    window.location.hash = placeReturnHref(from, categoryId, itemId).slice(1);
    return true;
  };

  return {
    onCancel: () => {
      if (returnToOrigin()) return;
      const item = findCachedItemById(categoryId, itemId);
      const map = getInteractiveMap();
      if (map && item?.longitude != null && item?.latitude != null) {
        map.easeTo({
          center: [item.longitude, item.latitude],
          zoom: Math.max(map.getZoom(), MARKER_FOCUS_ZOOM),
          duration: 500,
          essential: true,
        });
      }
      openMapItemDetail(categoryId, itemId, { flyTo: false });
    },
    onSaved: ({ categoryId: catId, itemId: id, latitude, longitude }) => {
      if (returnToOrigin()) return;
      handleMapDataChanged();
      const map = getInteractiveMap();
      setSelectedMapMarker(map, { categoryId: catId, itemId: id });
      if (map && longitude != null && latitude != null) {
        map.easeTo({
          center: [longitude, latitude],
          zoom: Math.max(map.getZoom(), MARKER_FOCUS_ZOOM),
          duration: 500,
          essential: true,
        });
      }
    },
  };
}

async function beginMovePin(categoryId, item) {
  const map = getInteractiveMap();
  if (!map || !item) return;

  await detailModals[categoryId]?.close?.();
  clearSelectedMapMarker(map);

  const handlers = createMapPinMoveHandlers(categoryId, item.id);

  await startMapPinMove({
    map,
    categoryId,
    item,
    ...handlers,
  });
}

function initDetailModals() {
  destroyCategoryDetailModals(detailModals);
  detailModals = initCategoryDetailModals(MAP_DETAIL_CATEGORIES, {
    onChanged: () => handleMapDataChanged(),
    onClose: () => {
      if (!isMapPinMoveActive()) {
        clearSelectedMapMarker(getInteractiveMap());
      }
    },
    onEdit: async (categoryId, item) => {
      await detailModals[categoryId]?.close?.();
      addItemModal?.openEdit(categoryId, item);
    },
    onMovePin: (categoryId, item) => {
      void beginMovePin(categoryId, item);
    },
  });
}

function destroyDetailModals() {
  destroyCategoryDetailModals(detailModals);
  detailModals = {};
}

function handleMarkerClick({ categoryId, itemId }) {
  if (isMapPinMoveActive()) return;
  openMapItemDetail(categoryId, itemId, { flyTo: true });
}

function openMapFocusFromHash(map) {
  const focus = getMapPlaceFromHash();
  if (!focus) return false;

  if (focus.move) {
    const item = findCachedItemById(focus.categoryId, focus.itemId);
    if (!item) return false;
    clearMapPlaceHash();
    const handlers = createMapPinMoveHandlers(focus.categoryId, focus.itemId, { from: focus.from });
    void startMapPinMove({
      map,
      categoryId: focus.categoryId,
      item,
      ...handlers,
    });
    return true;
  }

  const opened = openMapItemDetail(focus.categoryId, focus.itemId);
  if (opened) clearMapPlaceHash();
  return opened;
}

function handleMarkersReady(map) {
  if (!map) return;

  const hasHashFocus = Boolean(getMapPlaceFromHash());
  tryInitialMapFit(map, { skip: hasHashFocus, userLocation: getLastUserLocation() });

  if (hasHashFocus && !mapReadyHandled) {
    openMapFocusFromHash(map);
  }

  mapReadyHandled = true;
}

function scheduleMapPageFinalize() {
  requestAnimationFrame(() => {
    getInteractiveMap()?.resize();
  });
}

function handleLayerToggled() {
  const map = getInteractiveMap();
  if (!map) return;
  onMapLayerToggled(map);
}

export async function initMapPage(user, { addItemModal: sharedModal } = {}) {
  pageAbort?.abort();
  pageAbort = new AbortController();
  mapReadyHandled = false;
  resetMapPageFit();
  stopMapPinMove({ restore: false });

  void initCustomOptions();
  const mapDataReady = ensureMapDataReady().catch((error) => {
    devWarn(error?.message || error);
  });

  addItemModal = sharedModal ?? initAddItem({
    user,
    onAdded: handleMapDataChanged,
    onUpdated: handleMapDataChanged,
  });

  travelModeControls = initMapTravelModeControls({
    signal: pageAbort.signal,
    getMap: getInteractiveMap,
    getAddItemModal: () => addItemModal,
    showFeedback: showMapControlFeedback,
    syncUi: syncTravelModeUi,
    onModeChanged: () => {
      updateMapFilterBadge();
      updateHeaderSub();
    },
  });

  initDetailModals();
  setMapMarkerSelectionPrunedHandler(closeOpenMapDetail);
  updateHeaderSub();
  syncMapTravelFocusChip();

  void ensureMapTilesPrewarmed();

  await initInteractiveMap({
    signal: pageAbort.signal,
    onLayerToggled: handleLayerToggled,
    onMarkerClick: handleMarkerClick,
    onMarkersReady: handleMarkersReady,
    onTravelModeToggle: (opts) => travelModeControls?.toggleTravelMode(opts),
  });
  if (pageAbort?.signal.aborted) return;

  void mapDataReady.then(() => {
    if (pageAbort?.signal.aborted) return;
    handleMapDataChanged();
    const map = getInteractiveMap();
    if (map && getMapPlaceFromHash() && !openMapFocusFromHash(map)) {
      const focus = getMapPlaceFromHash();
      clearMapPlaceHash();
      if (focus?.move) devWarn('move pin: item introuvable', focus);
    }
  });

  const map = getInteractiveMap();
  const controlsRoot = document.getElementById('map-controls');
  if (map && controlsRoot) {
    initMapFilters({
      map,
      signal: pageAbort.signal,
      syncLayerButtons: () => syncMapLayerButtons(controlsRoot),
    });
  }

  initMapSearch({
    signal: pageAbort.signal,
    onSelect: ({ categoryId, itemId }) => {
      if (isMapPinMoveActive()) return;
      openMapItemDetail(categoryId, itemId, { flyTo: true });
    },
    onShowAllPlaces: () => {
      const input = document.getElementById('map-search-input');
      if (input) {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    },
    onEnableGeoloc: async () => {
      await setUserLocationEnabled(true);
      const map = getInteractiveMap();
      if (map) focusMapOnUserLocation(map);
    },
  });

  document.getElementById('map-travel-focus-chip-close')?.addEventListener('click', () => {
    travelModeControls?.deactivateTravelMode?.();
  }, { signal: pageAbort.signal });

  scheduleMapPageFinalize();
}

export function destroyMapPage() {
  pageAbort?.abort();
  pageAbort = null;
  mapReadyHandled = false;
  travelModeControls = null;
  travelFocusChipToken += 1;
  stopMapPinMove({ restore: false });
  setMapMarkerSelectionPrunedHandler(null);
  destroyMapFilters();
  destroyMapSearch();
  destroyDetailModals();
  destroyInteractiveMap();
}

export function refreshMapPage() {
  handleMapDataChanged();
}
