import { getCategoryById } from '../config.js?v=165';
import { devError } from '../lib/dev-log.js?v=159';
import { formatPrice } from '../lib/price-format.js?v=159';
import { sanitizeHttpsUrl, sanitizeImageUrl } from '../lib/safe-url.js?v=159';
import { createDetailImageMediaLoader } from './place-detail-media-loader.js?v=160';
import { updateItem, deleteItem } from '../firebase/firestore.js?v=159';
import { syncCachedItemWrite } from '../data/appDataCache.js?v=160';
import { getFieldOptionLabel, initCustomOptions } from '../lib/custom-types.js?v=173';
import { renderDecorationIcon } from '../pages/decorations/IconsType.js?v=159';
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
  confirmItemDeletion,
} from './item-detail-shared.js?v=160';
import {
  createDetailListSelection,
  renderDetailBadge,
  renderDetailLinkBadge,
  renderDetailMediaBlock,
  renderDetailPlaceMedia,
  revealDetailPlacePhoto,
  showDetailMediaIconFallback,
  renderDetailMetaRow,
} from './category-detail-layout.js?v=160';

const COLLECTION = 'decorations';
const ITEM_ID_ATTR = 'data-decoration-id';
const DONE_LABELS = getCategoryDoneToggleLabels(COLLECTION);

const LINK_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>
`;

function renderDecorationSlotBadge(fieldLabel, value) {
  if (!value) return '';
  return `
    <span class="url-import-preview__price-badge wishlist-detail-priority-badge">
      <span class="wishlist-detail-priority-label">${escapeHtml(fieldLabel)}</span>
      <span class="wishlist-detail-priority-value">${escapeHtml(value)}</span>
    </span>
  `;
}

function renderDecorationMediaSlotBadges(typeLabel, pieceLabel) {
  return [
    typeLabel ? renderDecorationSlotBadge('Type', typeLabel) : '',
    pieceLabel ? renderDecorationSlotBadge('Pièce', pieceLabel) : '',
  ].join('');
}

function renderDecorationCornerIcon() {
  return `
    <span class="cat-panel-icon url-import-preview__price-badge act-detail-media-type-icon" aria-hidden="true">
      ${renderDecorationIcon({ width: 24, height: 24 })}
    </span>
  `;
}

function getLinkLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function renderDecorationLinkBadge(item) {
  const safeUrl = sanitizeHttpsUrl(item.lien?.trim() || '');
  if (!safeUrl) return '';
  return renderDetailLinkBadge(safeUrl, getLinkLabel(safeUrl), { icon: LINK_ICON });
}

function renderDecorationDetailScroll(item, category, {
  placeMedia = null,
  photoVisible = false,
  isMediaLoading = false,
} = {}) {
  const esc = escapeHtml;
  const typeLabel = item.type
    ? getFieldOptionLabel(category.id, 'type', item.type)
    : '';
  const pieceLabel = item.piece
    ? getFieldOptionLabel(category.id, 'piece', item.piece)
    : '';
  const priceRaw = formatPrice(item.prix);
  const priceLabel = priceRaw && !/^gratuit$/i.test(priceRaw.trim()) ? priceRaw : '';
  const linkBadge = renderDecorationLinkBadge(item);
  const priceBadge = priceLabel ? renderDetailBadge(priceLabel) : '';
  const iconHtml = renderDecorationIcon({ width: 48, height: 48 });
  const media = renderDetailPlaceMedia(placeMedia, {
    fallbackIconHtml: iconHtml,
    photoVisible,
    isLoading: isMediaLoading,
  });

  return `
    ${renderDetailMediaBlock(media, {
      slotHtml: renderDecorationMediaSlotBadges(typeLabel, pieceLabel),
      cornerSlotHtml: renderDecorationCornerIcon(),
    })}
    <h3 class="act-detail-name">${esc(item.nom || '')}</h3>
    ${renderDetailMetaRow(linkBadge, priceBadge)}
    ${item.notes?.trim() ? `<p class="act-detail-description">${esc(item.notes.trim())}</p>` : ''}
  `;
}

export function initDecorationDetail({ onChanged, onEdit, theme = 'nature' } = {}) {
  const category = getCategoryById(COLLECTION);
  let currentItem = null;
  let isBusy = false;
  const mediaLoader = createDetailImageMediaLoader({
    getImageUrl: (item) => sanitizeImageUrl(item.imageUrl),
    logLabel: 'decoration detail image',
  });
  const { setSelectedItem, getSelectedRow } = createDetailListSelection(ITEM_ID_ATTR);

  const { overlay, bodyEl, closeBtn } = createDetailModalOverlay({
    overlayId: 'decoration-detail-overlay',
    title: 'Décoration',
    theme,
  });
  const abort = new AbortController();
  const { signal } = abort;

  function renderContent(item) {
    const resolvedMedia = mediaLoader.getActivePlaceMedia();
    const photoVisible = resolvedMedia?.type === 'photo';
    const isMediaLoading = mediaLoader.canLoad(item) && !photoVisible;

    bodyEl.innerHTML = wrapDetailContentHtml(`
        ${renderDecorationDetailScroll(item, category, {
          placeMedia: resolvedMedia,
          photoVisible,
          isMediaLoading,
        })}
        ${renderDoneToggle(Boolean(item.done), isBusy, DONE_LABELS)}
    `, { done: item.done, isBusy });

    bodyEl.querySelector('#act-detail-done')?.addEventListener('click', handleToggleDone);
    bodyEl.querySelector('#act-detail-edit')?.addEventListener('click', handleEdit);
    bodyEl.querySelector('#act-detail-delete')?.addEventListener('click', handleDelete);
  }

  function loadDecorationImage(item) {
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
      entityLabel: 'Cette décoration',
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
      loadDecorationImage(item);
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
