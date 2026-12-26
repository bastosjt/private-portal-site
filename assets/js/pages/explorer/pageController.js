import { ensurePrefetch, findCachedItemById } from '../../data/appDataCache.js?v=160';
import {
  mapPlaceMoveHref,
  getRouteFromHash,
  getPlaceFromHash,
  clearPlaceHash,
} from '../../navigation/router.js?v=160';
import { destroyCategoryDetailModals, initCategoryDetailModals } from '../../ui/category-detail-registry.js?v=160';
import { renderQuickAccess } from '../../ui/explorer-section.js?v=160';
import { destroyExplorerSearch, initExplorerSearch } from './explorer-search.js?v=160';

const EXPLORER_DETAIL_CATEGORIES = ['activities', 'restaurants', 'movies', 'travels', 'wishlist', 'decorations'];

let pageAbort = null;
let detailModals = {};

async function loadExplorerData() {
  await ensurePrefetch();
  renderQuickAccess();
}

function initDetailModals() {
  destroyCategoryDetailModals(detailModals);
  detailModals = initCategoryDetailModals(EXPLORER_DETAIL_CATEGORIES, {
    onChanged: () => loadExplorerData(),
    onMovePin: async (categoryId, item) => {
      await detailModals[categoryId]?.close?.();
      window.location.hash = mapPlaceMoveHref(categoryId, item.id, {
        from: getRouteFromHash(),
      }).slice(1);
    },
  });
}

function openReturnedPlace() {
  const place = getPlaceFromHash();
  if (!place || place.route !== 'explorer') return;
  openExplorerItemDetail(place.categoryId, place.itemId);
  clearPlaceHash();
}

function openExplorerItemDetail(categoryId, itemId) {
  const item = findCachedItemById(categoryId, itemId);
  const modal = detailModals[categoryId];
  if (!item || !modal) return;
  modal.open(item);
}

export async function initExplorerPage() {
  pageAbort?.abort();
  pageAbort = new AbortController();

  initDetailModals();
  renderQuickAccess();
  void loadExplorerData().then(() => {
    if (pageAbort?.signal.aborted) return;
    openReturnedPlace();
  });

  initExplorerSearch({
    signal: pageAbort.signal,
    onSelect: ({ categoryId, itemId }) => openExplorerItemDetail(categoryId, itemId),
  });
}

export function refreshExplorerPage() {
  return loadExplorerData();
}

export function destroyExplorerPage() {
  pageAbort?.abort();
  pageAbort = null;
  destroyExplorerSearch();
  destroyCategoryDetailModals(detailModals);
  detailModals = {};
}
