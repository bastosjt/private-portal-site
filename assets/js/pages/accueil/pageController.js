import { BASE_THEME, COUPLE_START_DATE, MAP_THEME, getCategoryById, getUserDisplayName } from '../../config.js?v=165';
import {
  ensurePrefetch,
  findCachedItemById,
  getNearestMapPlacesFromCache,
  countGeolocatedPlacesFromCache,
} from '../../data/appDataCache.js?v=160';
import { getUserLocationLngLat, onUserLocationChange } from '../../lib/user-location.js?v=160';
import { MAP_FALLBACK_CENTER } from '../carte/map-markers.js?v=165';
import { initCustomOptions, getFieldOptionLabel } from '../../lib/custom-types.js?v=173';
import { animateCount, animateCountElements } from '../../lib/animate-count.js?v=159';
import { escapeHtml } from '../../lib/escape-html.js?v=159';
import { renderNavIcon } from '../../lib/lucide-icon.js?v=159';
import {
  mapPlaceHref,
  mapPlaceMoveHref,
  getRouteFromHash,
  getPlaceFromHash,
  clearPlaceHash,
} from '../../navigation/router.js?v=160';
import { destroyCategoryDetailModals, initCategoryDetailModals } from '../../ui/category-detail-registry.js?v=160';
import { initAddItem } from '../../ui/add-item.js?v=160';
import { sidebarIcon } from '../../ui/sidebar.js?v=160';
import { warmMapForApp } from '../carte/map-warmup.js?v=165';
import {
  destroyHomeMapPreview,
  initHomeMapPreview,
  isHomeMapPreviewActive,
  syncHomeMapPreview,
} from './home-map-preview.js?v=165';
import { destroyDaysStoryLoveHearts, initDaysStoryLoveHearts } from './days-story-love.js?v=159';
import { renderExplorerSection } from '../../ui/explorer-section.js?v=160';
import { setPageHeaderSub, setPageHeaderTitle } from '../../ui/page-header.js?v=160';
import { renderActivityTypeIcon } from '../activites/IconsType.js?v=159';
import {
  renderActivityListTypeIcon,
  renderTravelListTypeIcon,
} from '../activites/scheduleDisplay.js?v=160';
import { renderRestaurantTypeIcon } from '../restaurants/IconsType.js?v=159';
import { renderTravelTypeIcon } from '../voyages/IconsType.js?v=159';
import { renderTaggedListTypeIcon } from '../../lib/item-tags.js?v=160';
import { getDisplayNameForUid, getPartnerUid } from '../../lib/user-profile.js?v=160';

const HOME_DETAIL_CATEGORIES = ['activities', 'restaurants', 'movies', 'travels', 'wishlist', 'decorations'];
const HOME_COUNT_ANIM = { stagger: 48, duration: 980 };

let currentUserName = '';
let currentUserUid = '';
let addItemModal = null;
let stopNearbyLocationListener = null;
let reunionTimer = null;
const REUNION_AT = new Date(2026, 11, 30, 9, 43, 0);
let detailModals = {};

function getItemTitle(item, titleKey) {
  return item[titleKey] || item.nom || item.titre || 'Sans titre';
}

function getDaysTogether(startDateStr) {
  const start = new Date(startDateStr);
  const now = new Date();
  start.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  const diff = Math.floor((now - start) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

function formatStartDate(startDateStr) {
  return new Date(startDateStr).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 6) return 'Bonne nuit';
  if (hour < 12) return 'Bonjour';
  if (hour < 18) return 'Bon après-midi';
  return 'Bonsoir';
}

function getGreetingLabel() {
  const base = getGreeting();
  return currentUserName ? `${base} ${currentUserName}` : base;
}

function getPartnerDisplayName(viewerUid) {
  const partnerUid = getPartnerUid(viewerUid);
  if (!partnerUid) return '';
  const name = getDisplayNameForUid(partnerUid);
  const firstName = name.split(/\s+/).filter(Boolean)[0];
  return firstName || '';
}

function buildHomeHeaderSubtitle() {
  const partnerName = getPartnerDisplayName(currentUserUid);
  if (!partnerName) return 'Votre espace à deux';
  return `Votre espace à deux avec ${partnerName}`;
}

function refreshHomeHeader() {
  void setPageHeaderTitle(getGreetingLabel(), { animate: false });
  void setPageHeaderSub(buildHomeHeaderSubtitle(), { animate: false });
}

function renderNearbySkeleton() {
  return `
    <div class="home-nearby-map">
      <div class="home-nearby-map-preview home-nearby-map-preview--skeleton skel-shimmer" aria-hidden="true"></div>
    </div>
    <div class="home-nearby-places" aria-hidden="true">
      ${Array.from({ length: 3 }, () => `
        <div class="home-nearby-place home-nearby-place--skeleton">
          <div class="skel-block skel-block--nearby-icon skel-shimmer"></div>
          <div class="home-nearby-place-copy">
            <div class="skel-block skel-block--nearby-title skel-shimmer"></div>
            <div class="skel-block skel-block--nearby-loc skel-shimmer"></div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function getNearbyOriginLngLat() {
  return getUserLocationLngLat() || MAP_FALLBACK_CENTER;
}

function renderNearbyPlaceIcon(categoryId, item) {
  const iconOpts = { strokeWidth: 2, width: 16, height: 16 };
  const theme = getCategoryById(categoryId)?.theme;

  switch (categoryId) {
    case 'activities':
      return renderActivityListTypeIcon(item, (value) => renderActivityTypeIcon(value, iconOpts), {
        getDisponibiliteLabel: (value) => getFieldOptionLabel('activities', 'disponibilite', value),
        escapeHtml,
        showPeriod: false,
        theme: theme || 'cyan',
      });
    case 'restaurants':
      return renderTaggedListTypeIcon(item, (value) => renderRestaurantTypeIcon(value, iconOpts), {
        categoryId: 'restaurants',
        escapeHtml,
        theme: theme || 'rose',
      });
    case 'travels':
      return renderTravelListTypeIcon(item, (value) => renderTravelTypeIcon(value, iconOpts), {
        escapeHtml,
        theme: theme || 'blue',
      });
    default:
      return sidebarIcon(getCategoryById(categoryId)?.icon || 'activity');
  }
}

function getNearbyPlaceTag(categoryId, item) {
  const cat = getCategoryById(categoryId);
  const fallback = cat?.label?.replace(' & Séries', '') || 'Lieu';

  if (categoryId === 'activities') {
    return getFieldOptionLabel('activities', 'categorie', item?.categorie) || fallback;
  }
  if (categoryId === 'restaurants') {
    return getFieldOptionLabel('restaurants', 'type', item?.type) || fallback;
  }
  if (categoryId === 'travels') {
    return getFieldOptionLabel('travels', 'type', item?.type) || fallback;
  }
  return fallback;
}

function renderNearbyDistanceBadge(distanceLabel) {
  return `
    <span class="act-list-status url-import-preview__price-badge home-nearby-place-distance-badge">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="3 11 22 2 13 21 11 13 3 11"/>
      </svg>
      ${escapeHtml(distanceLabel)}
    </span>
  `;
}

function buildNearbySubtitle(nearestCount) {
  if (nearestCount === 0) return 'Aucun lieu à proximité';

  const proximityHint = getUserLocationLngLat() ? 'depuis vous' : 'à vol d\'oiseau';
  if (nearestCount === 1) return `Le plus proche ${proximityHint}`;
  return `${nearestCount} plus proches ${proximityHint}`;
}

function renderNearbyMapPreview() {
  return `
    <a href="#carte" class="home-nearby-map-link" aria-label="Ouvrir la carte interactive">
      <div class="home-nearby-map-preview" data-theme="${MAP_THEME}">
        <span class="home-nearby-map-preview-fallback" aria-hidden="true"></span>
        <div class="home-nearby-map-preview-canvas" id="home-nearby-map-canvas" aria-hidden="true"></div>
        <span class="home-nearby-map-preview-grid" aria-hidden="true"></span>
        <span class="home-nearby-map-preview-copy">
          <span class="home-nearby-map-preview-title">Carte interactive</span>
          <span class="home-nearby-map-preview-text">Voir la carte</span>
        </span>
      </div>
    </a>
  `;
}

function updateNearbyPlacesHost(inner, placesHtml) {
  let placesHost = inner.parentElement?.querySelector(':scope > .home-nearby-places');
  if (!placesHtml) {
    placesHost?.remove();
    return;
  }
  if (!placesHost && inner.parentElement) {
    placesHost = document.createElement('div');
    placesHost.className = 'home-nearby-places';
    placesHost.setAttribute('role', 'list');
    inner.parentElement.appendChild(placesHost);
  }
  if (placesHost) placesHost.innerHTML = placesHtml;
}

function renderNearbySection() {
  const inner = document.getElementById('home-nearby-inner');
  const subEl = document.getElementById('home-nearby-sub');
  if (!inner) return;

  if (inner.classList.contains('is-loading')) {
    destroyHomeMapPreview();
    inner.innerHTML = renderNearbySkeleton();
    return;
  }

  const totalPlaces = countGeolocatedPlacesFromCache({ includeTravelLinked: true });
  const places = getNearestMapPlacesFromCache(4, getNearbyOriginLngLat(), {
    includeTravelLinked: true,
  });

  if (subEl) {
    subEl.textContent = buildNearbySubtitle(places.length);
  }

  const placesHtml = places.map(({ categoryId, item, title, distanceLabel }) => {
    const cat = getCategoryById(categoryId);
    const theme = cat?.theme || BASE_THEME;
    const tag = getNearbyPlaceTag(categoryId, item);

    return `
      <a
        href="${mapPlaceHref(categoryId, item.id)}"
        class="home-nearby-place"
        data-theme="${theme}"
        aria-label="Voir ${escapeHtml(title)} sur la carte"
      >
        <span class="cat-panel-icon url-import-preview__price-badge" aria-hidden="true">${renderNearbyPlaceIcon(categoryId, item)}</span>
        <span class="home-nearby-place-copy">
          <span class="home-nearby-place-tag">${escapeHtml(tag)}</span>
          <span class="home-nearby-place-title">${escapeHtml(title)}</span>
        </span>
        ${renderNearbyDistanceBadge(distanceLabel)}
        <span class="home-nearby-place-arrow" aria-hidden="true">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <path d="m9 18 6-6-6-6"/>
          </svg>
        </span>
      </a>
    `;
  }).join('');

  const liveCanvas = document.getElementById('home-nearby-map-canvas');
  if (liveCanvas && inner.contains(liveCanvas) && isHomeMapPreviewActive() && totalPlaces > 0) {
    updateNearbyPlacesHost(inner, placesHtml);
    syncHomeMapPreview();
    return;
  }

  const mapPreview = totalPlaces > 0
    ? renderNearbyMapPreview()
    : `
      <div class="home-nearby-map">
        <div class="act-map-placeholder home-nearby-map-placeholder">
          <span class="act-map-placeholder-icon" aria-hidden="true">
            ${renderNavIcon('map', { strokeWidth: 1.75, width: 24, height: 24 })}
          </span>
          <p class="act-map-placeholder-title">Aucun lieu géolocalisé</p>
          <p class="act-map-placeholder-text">Ajoutez un lieu à vos activités, restaurants ou voyages pour les voir sur la carte.</p>
        </div>
      </div>
    `;

  if (!places.length) {
    updateNearbyPlacesHost(inner, '');
    inner.innerHTML = mapPreview;
    if (totalPlaces > 0) initHomeMapPreview();
    else destroyHomeMapPreview();
    return;
  }

  inner.innerHTML = `
    <div class="home-nearby-map">
      ${mapPreview}
    </div>
  `;
  updateNearbyPlacesHost(inner, placesHtml);

  if (totalPlaces > 0) initHomeMapPreview();
  else destroyHomeMapPreview();
}

function initDetailModals() {
  destroyCategoryDetailModals(detailModals);
  detailModals = initCategoryDetailModals(HOME_DETAIL_CATEGORIES, {
    onChanged: () => loadHomeData(),
    onMovePin: async (categoryId, item) => {
      await detailModals[categoryId]?.close?.();
      window.location.hash = mapPlaceMoveHref(categoryId, item.id, {
        from: getRouteFromHash(),
      }).slice(1);
    },
  });
}

function destroyDetailModals() {
  destroyCategoryDetailModals(detailModals);
  detailModals = {};
}

function reunionParts(now = Date.now()) {
  const remaining = REUNION_AT.getTime() - now;
  if (remaining <= 0) return null;
  const totalSeconds = Math.floor(remaining / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function ensureReunionDigitSlots(valueEl, length) {
  const slots = [...valueEl.querySelectorAll('.reunion-digit-slot')];
  if (slots.length === length) return slots;

  valueEl.replaceChildren(
    ...Array.from({ length }, () => {
      const slot = document.createElement('span');
      slot.className = 'reunion-digit-slot';
      slot.setAttribute('aria-hidden', 'true');
      const face = document.createElement('span');
      face.className = 'reunion-digit-face is-current';
      face.textContent = '–';
      slot.append(face);
      return slot;
    }),
  );

  return [...valueEl.querySelectorAll('.reunion-digit-slot')];
}

function settleReunionDigit(slot, nextChar) {
  window.clearTimeout(slot._flipTimer);
  slot.replaceChildren();
  const face = document.createElement('span');
  face.className = 'reunion-digit-face is-current';
  face.textContent = nextChar;
  slot.append(face);
}

function flipReunionDigit(slot, nextChar, { animate }) {
  const current = slot.querySelector('.reunion-digit-face.is-current');
  if (current?.textContent === nextChar && !slot.querySelector('.reunion-digit-face.is-incoming')) {
    return;
  }

  if (!animate || prefersReducedMotion()) {
    settleReunionDigit(slot, nextChar);
    return;
  }

  if (!current) {
    settleReunionDigit(slot, nextChar);
    return;
  }

  window.clearTimeout(slot._flipTimer);
  slot.querySelectorAll('.reunion-digit-face:not(.is-current)').forEach((face) => face.remove());

  const outgoing = current;
  outgoing.classList.remove('is-current');
  outgoing.classList.add('is-outgoing');

  const incoming = document.createElement('span');
  incoming.className = 'reunion-digit-face is-incoming';
  incoming.textContent = nextChar;
  slot.append(incoming);

  const finish = () => {
    if (!incoming.isConnected) return;
    settleReunionDigit(slot, nextChar);
  };

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      outgoing.classList.add('is-leaving');
      incoming.classList.add('is-settled');
    });
  });

  incoming.addEventListener('transitionend', (event) => {
    if (event.target !== incoming || event.propertyName !== 'transform') return;
    finish();
  }, { once: true });

  slot._flipTimer = window.setTimeout(finish, 580);
}

function setReunionValue(valueEl, text, { animate }) {
  if (!valueEl) return;
  valueEl.dataset.value = text;
  const slots = ensureReunionDigitSlots(valueEl, text.length);
  [...text].forEach((char, index) => {
    flipReunionDigit(slots[index], char, { animate });
  });
}

function renderReunionCountdown({ animate = true } = {}) {
  const root = document.getElementById('reunion-countdown');
  if (!root) return;

  const parts = reunionParts();
  const label = root.querySelector('.reunion-countdown-label');
  if (!parts) {
    root.classList.add('is-now');
    if (label) label.textContent = 'C’est maintenant';
    root.setAttribute('aria-label', 'C’est maintenant');
    return;
  }

  root.classList.remove('is-now');
  const units = [
    ['days', parts.days, parts.days > 1 ? 'jours' : 'jour'],
    ['hours', parts.hours, parts.hours > 1 ? 'heures' : 'heure'],
    ['minutes', parts.minutes, 'min'],
    ['seconds', parts.seconds, 'sec'],
  ];
  const shouldAnimate = animate && root.dataset.reunionReady === 'true';
  for (const [key, value, unit] of units) {
    const valueEl = root.querySelector(`[data-reunion="${key}"]`);
    const labelEl = root.querySelector(`[data-reunion-label="${key}"]`);
    const text = key === 'days' ? String(value) : String(value).padStart(2, '0');
    setReunionValue(valueEl, text, { animate: shouldAnimate });
    if (labelEl && labelEl.textContent !== unit) labelEl.textContent = unit;
  }
  root.dataset.reunionReady = 'true';
  if (label && label.textContent !== 'On se revoit dans') label.textContent = 'On se revoit dans';
  root.setAttribute(
    'aria-label',
    `On se revoit dans ${parts.days} ${parts.days > 1 ? 'jours' : 'jour'}, ${parts.hours} ${parts.hours > 1 ? 'heures' : 'heure'}, ${parts.minutes} min et ${parts.seconds} sec`,
  );
}

function startReunionCountdown() {
  stopReunionCountdown();
  renderReunionCountdown({ animate: false });
  reunionTimer = window.setInterval(() => renderReunionCountdown({ animate: true }), 1000);
}

function stopReunionCountdown() {
  if (reunionTimer) window.clearInterval(reunionTimer);
  reunionTimer = null;
}

export function destroyHomePage() {
  stopNearbyLocationListener?.();
  stopNearbyLocationListener = null;
  stopReunionCountdown();
  destroyHomeMapPreview();
  destroyDaysStoryLoveHearts();
  destroyDetailModals();
}

export async function initHomePage(user, { addItemModal: sharedModal } = {}) {
  destroyHomePage();
  void initCustomOptions();

  currentUserName = getUserDisplayName(user);
  currentUserUid = user?.uid || '';
  addItemModal = sharedModal ?? initAddItem({ user, onAdded: () => loadHomeData() });
  initDetailModals();
  refreshHomeHeader();
  renderDaysCounter();
  startReunionCountdown();
  initDaysStoryLoveHearts();

  const nearbyInner = document.getElementById('home-nearby-inner');

  if (nearbyInner && !nearbyInner.innerHTML) nearbyInner.innerHTML = renderNearbySkeleton();

  stopNearbyLocationListener = onUserLocationChange(() => {
    const nearbyInner = document.getElementById('home-nearby-inner');
    if (nearbyInner && !nearbyInner.classList.contains('is-loading')) {
      renderNearbySection();
    }
  });
  await loadHomeData({ animateExplorerCounts: true });
}

function renderDaysCounter() {
  const days = getDaysTogether(COUPLE_START_DATE);
  const daysEl = document.getElementById('days-count');
  const sinceEl = document.getElementById('days-since');
  const labelEl = document.getElementById('days-label');

  if (daysEl) {
    daysEl.dataset.countTarget = String(days);
    daysEl.style.setProperty('--count-digits', String(days).length);
    daysEl.textContent = '0';
    animateCount(daysEl, days, { duration: HOME_COUNT_ANIM.duration });
  }
  if (sinceEl) {
    sinceEl.textContent = formatStartDate(COUPLE_START_DATE);
  }
  if (labelEl) {
    const unitEl = labelEl.querySelector('.days-stat-label-unit');
    if (unitEl) unitEl.textContent = days <= 1 ? 'jour' : 'jours';
  }
}

async function loadHomeData({ animateExplorerCounts = false } = {}) {
  await initCustomOptions();
  await ensurePrefetch();

  refreshHomeHeader();

  const nearbyInner = document.getElementById('home-nearby-inner');

  nearbyInner?.classList.remove('is-loading');

  renderNearbySection();
  if (window.matchMedia('(min-width: 640px)').matches) {
    const explorerRoot = document.getElementById('home-explorer');
    renderExplorerSection(explorerRoot, { animateCounts: animateExplorerCounts });
    if (animateExplorerCounts) {
      animateCountElements(explorerRoot, HOME_COUNT_ANIM);
    }
  }
  void warmMapForApp();
  openPlaceFromHash();
}

function openPlaceFromHash() {
  const place = getPlaceFromHash();
  if (!place || place.route !== 'accueil') return;
  const item = findCachedItemById(place.categoryId, place.itemId);
  if (item) detailModals[place.categoryId]?.open(item);
  clearPlaceHash();
}

export function refreshHomePage() {
  return loadHomeData();
}
