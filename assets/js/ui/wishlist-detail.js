import { getCategoryById } from '../config.js?v=159';
import { devError } from '../lib/dev-log.js?v=159';
import { updateItem, deleteItem } from '../firebase/firestore.js?v=159';
import { syncCachedItemWrite } from '../data/appDataCache.js?v=159';
import { formatItemPrice, formatPrice, hasItemPrice } from '../lib/price-format.js?v=159';
import { getFieldOptionLabel, initCustomOptions } from '../lib/custom-types.js?v=159';
import { waitForTransition, nextFrame } from '../lib/transitions.js?v=159';
import { lockScroll, unlockScroll } from '../lib/scroll-lock.js?v=159';
import { sanitizeHttpsUrl, sanitizeImageUrl } from '../lib/safe-url.js?v=159';
import { escapeHtml } from '../lib/escape-html.js?v=159';
import { getCategoryDoneToggleLabels } from '../lib/category-status-labels.js?v=159';
import {
  createDetailModalOverlay,
  DETAIL_MODAL_MS,
  renderDoneToggle,
  updateDoneToggleUI,
  wireModalDragClose,
  wrapDetailContentHtml,
  confirmItemDeletion,
} from './item-detail-shared.js?v=159';
import { renderWishlistPriorityIcon } from '../pages/wishlist/IconsType.js?v=159';
import { createDetailImageMediaLoader } from './place-detail-media-loader.js?v=159';
import {
  createDetailListSelection,
  renderDetailMediaBlock,
  renderDetailMetaRow,
  renderDetailPlaceMedia,
  revealDetailPlacePhoto,
  showDetailMediaIconFallback,
} from './category-detail-layout.js?v=159';

const COLLECTION = 'wishlist';
const DONE_LABELS = getCategoryDoneToggleLabels('wishlist');

function getFieldLabel(category, fieldName, value) {
  return getFieldOptionLabel(category.id, fieldName, value);
}

function getLinkLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

const LINK_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>
`;

function renderWishlistPriorityBadge(category, item) {
  if (!item.priorite) return '';

  const label = escapeHtml(getFieldLabel(category, 'priorite', item.priorite));
  return `
    <span class="url-import-preview__price-badge wishlist-detail-priority-badge wishlist-detail-priority-badge--${item.priorite}">
      <span class="wishlist-detail-priority-label">Priorité</span>
      <span class="wishlist-detail-priority-value">${label}</span>
    </span>
  `;
}

function renderWishlistImageBlock(item, category, {
  photoVisible = false,
  isMediaLoading = false,
  resolvedMedia = null,
} = {}) {
  const iconHtml = renderWishlistPriorityIcon(item.priorite, { width: 48, height: 48 });
  const priorityBadge = renderWishlistPriorityBadge(category, item);
  const media = renderDetailPlaceMedia(resolvedMedia, {
    fallbackIconHtml: iconHtml,
    photoVisible,
    isLoading: isMediaLoading,
  });

  const cornerIcon = `
    <span class="cat-panel-icon url-import-preview__price-badge act-detail-media-type-icon" aria-hidden="true">
      ${renderWishlistPriorityIcon(item.priorite, { width: 24, height: 24 })}
    </span>
  `;

  return renderDetailMediaBlock(media, { slotHtml: priorityBadge, cornerSlotHtml: cornerIcon });
}

function renderWishlistLinkBadge(item) {
  const rawLink = item.lien?.trim();
  if (!rawLink) return '';

  const safeUrl = sanitizeHttpsUrl(rawLink);
  const label = escapeHtml(getLinkLabel(rawLink));
  const content = `${LINK_ICON}<span>${label}</span>`;

  if (safeUrl) {
    return `
      <a
        href="${escapeHtml(safeUrl)}"
        class="url-import-preview__price-badge wishlist-detail-badge-link"
        target="_blank"
        rel="noopener noreferrer"
      >${content}</a>
    `;
  }

  return `<span class="url-import-preview__price-badge wishlist-detail-badge-link">${content}</span>`;
}

function renderWishlistPriceLabel(item) {
  if (hasItemPrice(item)) {
    return escapeHtml(formatItemPrice(item));
  }
  if (item.prix) {
    return escapeHtml(formatPrice(item.prix));
  }
  return '';
}

function renderWishlistLinkPriceRow(item) {
  const linkHtml = renderWishlistLinkBadge(item);
  const priceLabel = renderWishlistPriceLabel(item);
  if (!linkHtml && !priceLabel) return '';

  return renderDetailMetaRow(
    linkHtml,
    priceLabel ? `<span class="url-import-preview__price-badge">${priceLabel}</span>` : '',
  );
}

export function initWishlistDetail({ onChanged, onEdit, theme = 'pink' } = {}) {
  const category = getCategoryById('wishlist');
  let currentItem = null;
  let isBusy = false;
  const mediaLoader = createDetailImageMediaLoader({
    getImageUrl: (item) => sanitizeImageUrl(item.imageUrl),
    logLabel: 'wishlist detail image',
  });
  const { setSelectedItem, getSelectedRow } = createDetailListSelection('data-wishlist-id');

  const { overlay, bodyEl, closeBtn } = createDetailModalOverlay({
    overlayId: 'wishlist-detail-overlay',
    title: 'Wishlist',
    theme,
  });
  const abort = new AbortController();
  const { signal } = abort;

  function renderContent(item) {
    const resolvedMedia = mediaLoader.getActivePlaceMedia();
    const photoVisible = resolvedMedia?.type === 'photo';
    const isMediaLoading = mediaLoader.canLoad(item) && !photoVisible;

    bodyEl.innerHTML = wrapDetailContentHtml(`
        ${renderWishlistImageBlock(item, category, { photoVisible, isMediaLoading, resolvedMedia })}
        <h3 class="act-detail-name">${escapeHtml(item.nom)}</h3>
        ${renderWishlistLinkPriceRow(item)}

        ${renderDoneToggle(Boolean(item.done), isBusy, DONE_LABELS)}
    `, { done: item.done, isBusy });

    bodyEl.querySelector('#act-detail-done')?.addEventListener('click', handleToggleDone);
    bodyEl.querySelector('#act-detail-edit')?.addEventListener('click', handleEdit);
    bodyEl.querySelector('#act-detail-delete')?.addEventListener('click', handleDelete);
  }

  function loadWishlistImage(item) {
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

    async function handleDelete() {
    if (!currentItem || isBusy) return;

    const confirmed = await confirmItemDeletion({
      itemName: currentItem.nom,
      entityLabel: 'Cette envie',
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
    overlay.classList.remove('hidden');
    document.body.classList.add('modal-open');
    lockScroll();
    nextFrame().then(() => {
      overlay.classList.add('is-active');
      loadWishlistImage(item);
    });
  }

  async function close() {
    if (overlay.classList.contains('hidden')) return;

    dragClose.reset();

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
