import { getCategoryById } from '../config.js?v=159';
import { devError } from '../lib/dev-log.js?v=159';
import { fetchActivityDetailMedia, canLoadActivityPlacePhoto, getPlacePhotoMediaFromItem } from '../lib/google-place-photo.js?v=159';
import { createPlaceDetailMediaLoader } from './place-detail-media-loader.js?v=159';
import { updateItem, deleteItem } from '../firebase/firestore.js?v=159';
import { syncCachedItemWrite } from '../data/appDataCache.js?v=159';
import { formatItemPrice, hasItemPrice } from '../lib/price-format.js?v=159';
import { normalizeItemTags } from '../lib/item-tags.js?v=159';
import { getFieldOptionLabel, initCustomOptions } from '../lib/custom-types.js?v=159';
import { renderActivityScheduleNote } from '../pages/activites/scheduleDisplay.js?v=159';
import { renderActivityTypeIcon } from '../pages/activites/IconsType.js?v=159';
import { waitForTransition, nextFrame } from '../lib/transitions.js?v=159';
import { lockScroll, unlockScroll } from '../lib/scroll-lock.js?v=159';
import { escapeHtml } from '../lib/escape-html.js?v=159';
import { getCategoryDoneToggleLabels } from '../lib/category-status-labels.js?v=159';
import {
  createDetailModalOverlay,
  DETAIL_MODAL_MS,
  renderDoneToggle,
  updateDoneToggleUI,
  wireModalDragClose,
  wrapDetailContentHtml,
  itemHasMapPin,
  confirmItemDeletion,
} from './item-detail-shared.js?v=159';
import {
  createDetailListSelection,
  renderDetailBadge,
  renderDetailBadgeRow,
  renderDetailLocationBadge,
  renderDetailMediaBlock,
  renderDetailPlaceMedia,
  renderDetailMetaRow,
  renderDetailTravelBadge,
  revealDetailPlacePhoto,
  showDetailMediaIconFallback,
} from './category-detail-layout.js?v=159';

const COLLECTION = 'activities';
const ITEM_ID_ATTR = 'data-activity-id';
const DONE_LABELS = getCategoryDoneToggleLabels(COLLECTION);

function getFieldLabel(category, fieldName, value) {
  return getFieldOptionLabel(category.id, fieldName, value);
}

function renderActivitySlotBadge(fieldLabel, value) {
  if (!value) return '';
  return `
    <span class="url-import-preview__price-badge wishlist-detail-priority-badge">
      <span class="wishlist-detail-priority-label">${escapeHtml(fieldLabel)}</span>
      <span class="wishlist-detail-priority-value">${escapeHtml(value)}</span>
    </span>
  `;
}

function renderActivityMediaSlotBadges(item, label) {
  const badges = [];
  if (item.categorie) badges.push(renderActivitySlotBadge('Type', label('categorie', item.categorie)));
  normalizeItemTags(item.tags).forEach((tagValue) => {
    badges.push(renderActivitySlotBadge('Tag', label('tags', tagValue)));
  });
  return badges.join('');
}

function renderActivityTypeCornerIcon(item) {
  return `
    <span class="cat-panel-icon url-import-preview__price-badge act-detail-media-type-icon" aria-hidden="true">
      ${renderActivityTypeIcon(item.categorie, { width: 24, height: 24 })}
    </span>
  `;
}

function renderActivityDetailBadges(item) {
  const travelBadge = renderDetailTravelBadge(item);
  return renderDetailBadgeRow(travelBadge);
}

function renderActivityDetailScroll(item, category, {
  placeMedia = null,
  photoVisible = false,
  isMediaLoading = false,
} = {}) {
  const esc = escapeHtml;
  const label = (field, value) => getFieldLabel(category, field, value);
  const locationBadge = renderDetailLocationBadge(item, COLLECTION, { escapeHtml: esc });
  const priceBadge = hasItemPrice(item) ? renderDetailBadge(formatItemPrice(item)) : '';
  const iconHtml = renderActivityTypeIcon(item.categorie, { width: 48, height: 48 });
  const media = renderDetailPlaceMedia(placeMedia, {
    fallbackIconHtml: iconHtml,
    photoVisible,
    isLoading: isMediaLoading,
  });

  return `
    ${renderDetailMediaBlock(media, {
      slotHtml: renderActivityMediaSlotBadges(item, label),
      cornerSlotHtml: renderActivityTypeCornerIcon(item),
    })}
    <h3 class="act-detail-name">${esc(item.nom)}</h3>
    ${renderDetailMetaRow(locationBadge, priceBadge)}
    ${renderActivityDetailBadges(item)}
    ${renderActivityScheduleNote(item, {
      getDisponibiliteLabel: (value) => label('disponibilite', value),
      escapeHtml: esc,
    })}
  `;
}

export function initActivityDetail({ onChanged, onEdit, onMovePin, onClose, theme = 'cyan' } = {}) {
  const category = getCategoryById(COLLECTION);
  let currentItem = null;
  let isBusy = false;
  const mediaLoader = createPlaceDetailMediaLoader({
    canLoad: canLoadActivityPlacePhoto,
    fetchMedia: fetchActivityDetailMedia,
    getInstantMedia: getPlacePhotoMediaFromItem,
    logLabel: 'activity place media',
  });
  const { setSelectedItem, getSelectedRow } = createDetailListSelection(ITEM_ID_ATTR);

  const { overlay, bodyEl, closeBtn } = createDetailModalOverlay({
    overlayId: 'activity-detail-overlay',
    title: 'Activité',
    theme,
  });
  const abort = new AbortController();
  const { signal } = abort;

  function renderContent(item, { placeMedia = null } = {}) {
    const resolvedMedia = placeMedia || mediaLoader.getActivePlaceMedia();
    const photoVisible = resolvedMedia?.type === 'photo';
    const isMediaLoading = canLoadActivityPlacePhoto(item) && !photoVisible;

    bodyEl.innerHTML = wrapDetailContentHtml(`
        ${renderActivityDetailScroll(item, category, {
          placeMedia: resolvedMedia,
          photoVisible,
          isMediaLoading,
        })}

        ${renderDoneToggle(Boolean(item.done), isBusy, DONE_LABELS)}
    `, {
      done: item.done,
      isBusy,
      canMovePin: itemHasMapPin(item) && Boolean(onMovePin),
    });

    bodyEl.querySelector('#act-detail-done')?.addEventListener('click', handleToggleDone);
    bodyEl.querySelector('#act-detail-edit')?.addEventListener('click', handleEdit);
    bodyEl.querySelector('#act-detail-move-pin')?.addEventListener('click', handleMovePin);
    bodyEl.querySelector('#act-detail-delete')?.addEventListener('click', handleDelete);
  }

  function loadPlaceMedia(item) {
    return mediaLoader.loadPlaceMedia(item, {
      isCurrentItem: (entry) => currentItem?.id === entry.id,
      onLoaded: (_entry, placeMedia) => {
        revealDetailPlacePhoto(bodyEl.querySelector('.act-detail-media-wrap'), placeMedia.url);
      },
      onSettled: () => {
        showDetailMediaIconFallback(bodyEl.querySelector('.act-detail-media-stage'));
      },
    });
  }

  async function handleToggleDone() {
    if (!currentItem || isBusy) return;

    const done = !currentItem.done;
    isBusy = true;
    updateDoneToggleUI(bodyEl, done, true, DONE_LABELS);

    const content = bodyEl.querySelector('.act-detail-content');
    content?.classList.toggle('act-detail-content--done', done);

    try {
      await updateItem(COLLECTION, currentItem.id, { done });
      currentItem = { ...currentItem, done };
      syncCachedItemWrite(COLLECTION, currentItem.id, { patch: { done } });
      onChanged?.(COLLECTION, currentItem.id, { patch: true });
      await close();
    } catch (err) {
      devError('toggle done:', err);
      isBusy = false;
      updateDoneToggleUI(bodyEl, currentItem.done, false, DONE_LABELS);
      content?.classList.toggle('act-detail-content--done', currentItem.done);
    }
  }

  function handleEdit() {
    if (!currentItem || isBusy) return;
    onEdit?.(currentItem);
  }

  function handleMovePin() {
    if (!currentItem || isBusy || !itemHasMapPin(currentItem)) return;
    onMovePin?.(currentItem);
  }

  async function handleDelete() {
    if (!currentItem || isBusy) return;

    const confirmed = await confirmItemDeletion({
      itemName: currentItem.nom,
      entityLabel: 'Cette activité',
    });
    if (!confirmed) return;

    isBusy = true;
    renderContent(currentItem);

    try {
      const itemId = currentItem.id;
      await deleteItem(COLLECTION, itemId);
      syncCachedItemWrite(COLLECTION, itemId, { deleted: true });
      close();
      onChanged?.(COLLECTION, itemId, { deleted: true });
    } catch (err) {
      devError('deleteItem:', err);
    } finally {
      isBusy = false;
      if (currentItem) renderContent(currentItem);
    }
  }

  async function open(item) {
    if (!item) return;
    await initCustomOptions();
    currentItem = item;
    isBusy = false;
    renderContent(item);
    setSelectedItem(item.id);
    loadPlaceMedia(item);
    overlay.classList.remove('hidden');
    document.body.classList.add('modal-open');
    lockScroll();
    nextFrame().then(() => overlay.classList.add('is-active'));
  }

  async function close() {
    if (overlay.classList.contains('hidden')) return;

    dragClose.reset();
    onClose?.();
    mediaLoader.cleanupPlaceMedia();

    const rowToReveal = getSelectedRow();

    overlay.classList.remove('is-active');
    document.body.classList.remove('modal-open');
    unlockScroll();

    await waitForTransition(overlay.querySelector('.add-modal') || overlay, DETAIL_MODAL_MS);

    overlay.classList.add('hidden');
    setSelectedItem(null);
    rowToReveal?.scrollIntoView({ block: 'nearest' });
    currentItem = null;
    isBusy = false;
    bodyEl.innerHTML = '';
  }

  closeBtn.addEventListener('click', close);

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !overlay.classList.contains('hidden')) {
      close();
    }
  }, { signal });

  const dragClose = wireModalDragClose(overlay, close);

  function destroy() {
    abort.abort();
    dragClose.destroy();
    mediaLoader.cleanupPlaceMedia();
    overlay.classList.remove('is-active');
    overlay.classList.add('hidden');
    document.body.classList.remove('modal-open');
    unlockScroll();
    bodyEl.innerHTML = '';
    overlay.remove();
  }

  return { open, close, destroy };
}
