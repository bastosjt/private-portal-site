import { getCategoryById, getUserDisplayName, MAP_ACCENT } from '../../config.js?v=160';
import { getListPreferences, saveListPreferences } from '../../lib/user-profile.js?v=159';
import { formatItemPrice, formatListItemPrice, compareItemsByPrice } from '../../lib/price-format.js?v=159';
import { ensureItems, hasCachedItems, getCachedItems, findCachedItemById } from '../../data/appDataCache.js?v=159';
import { sidebarIcon } from '../../ui/sidebar.js?v=159';
import { renderEmptyStateHtml, renderEmptyStateCta } from '../../ui/empty-state.js?v=159';
import { initAddItem } from '../../ui/add-item.js?v=159';
import { initListFilters } from '../../ui/list-filters.js?v=159';
import {
  cleanupPickRollAnimation,
  runPickRollAnimation,
  syncPickInnerLayout,
} from '../../ui/pick-roll-animation.js?v=159';
import { renderPickLocationLine, renderPickPeriodLabel } from '../../ui/pick-result-display.js?v=159';
import { getCategoryFieldOptions, getFieldOptionLabel, initCustomOptions } from '../../lib/custom-types.js?v=159';
import { shouldShowInGlobalCategoryList } from '../../lib/travel-link.js?v=159';
import {
  addTodayPick,
  canPickToday,
  getDisplayedLatestPick,
  getPickQuotaLabel,
  getRemainingPicks,
  getTodayPickIds,
  loadDailyPicks,
  MAX_DAILY_PICKS,
  resetTodayPicks,
} from '../../firebase/dailyPicks.js?v=159';
import { buildFieldFilterOptions } from './filterOptions.js?v=159';
import { renderListToolbarHtml } from './listLayoutToolbar.js?v=159';
import { normalizeSearchText } from '../../lib/normalize-search.js?v=159';
import { escapeHtml } from '../../lib/escape-html.js?v=159';
import {
  navigate,
  mapPlaceMoveHref,
  getRouteFromHash,
  getPlaceFromHash,
  clearPlaceHash,
} from '../../navigation/router.js?v=159';
import { setPageHeaderSub } from '../../ui/page-header.js?v=159';
import { nextFrame, waitForTransition } from '../../lib/transitions.js?v=159';
import { swapViewPanels, resetViewSwap } from '../../ui/view-panel-swap.js?v=159';

export const DEFAULT_SORT_OPTIONS = [
  { id: 'alpha', label: 'Ordre alphabétique', shortLabel: 'A → Z' },
  { id: 'recent', label: 'Plus récent', shortLabel: 'Récent' },
  { id: 'price-asc', label: 'Prix croissant', shortLabel: 'Prix ↑' },
  { id: 'price-desc', label: 'Prix décroissant', shortLabel: 'Prix ↓' },
];

function dataAttrToDatasetKey(attr) {
  return attr.replace(/^data-/, '').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function renderStatusBadge(done, { doneLabel, todoLabel }) {
  return `
    <span class="act-list-status url-import-preview__price-badge ${done ? 'act-list-status--done' : 'act-list-status--todo'}">
      ${done ? `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
      ` : `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9"/>
        </svg>
      `}
      ${done ? doneLabel : todoLabel}
    </span>
  `;
}

function revealContentEl(el) {
  if (!el) return;
  el.classList.add('is-revealing');
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      el.classList.remove('is-revealing');
    });
  });
}

function renderPickCenteredMessage(title, text, { ctaHtml = '' } = {}) {
  return renderEmptyStateHtml({
    title,
    description: text,
    ctaHtml,
    extraClass: 'empty-state--pick',
  });
}

/**
 * Factory for activités / restaurants list pages (pioche, filtres, liste, détail).
 */
export function createListPageController(config) {
  const {
    categoryId,
    collection,
    pickScope = categoryId,
    theme,
    dom,
    itemIdAttr,
    filterFieldKeys,
    sortOptions = DEFAULT_SORT_OPTIONS,
    statusFilterOptions,
    filterDefaults,
    getFilterSections,
    labels,
    sidebarIconKey,
    initDetail,
    renderTypeIcon,
    renderListMeta,
    renderLocation,
    getItemRowClasses = () => '',
    renderItemBodyExtra = () => '',
    getPickLocation = () => '',
    titleKey = 'nom',
    subTitleElId = 'list-sub',
    useTodoHeaderSubtitle = true,
    mapTab: mapTabOptions = null,
    pageRootClass = 'activities-page',
    searchKeys = null,
    renderListGroups = null,
    renderGroupListItem = null,
    renderGroupHead = null,
    resolveListItemFromRow = null,
    preloadCollections = [],
    watchCollections = [],
    listControlsMount = null,
    filterBadgeExcludeKeys = [],
    filterByStatus = null,
    excludeTravelLinkedFromList = false,
    defaultCollapsedGroups = ['done'],
    enablePick = true,
    authorPanels = null,
  } = config;

  let allItems = [];
  let currentSort = 'alpha';
  let activeFilters = { ...filterDefaults };
  let searchQuery = '';
  let listHasAnimated = false;
  let filterContentToken = 0;
  let addItemModal = null;
  let detailModal = null;
  let filterModal = null;
  let listControls = null;
  let collapsedListGroups = new Set(defaultCollapsedGroups);
  let seededCollapsedGroups = new Set();
  let isRolling = false;
  let pageAbort = null;
  let currentUserUid = null;
  let listViewMode = 'list';
  let listLayoutMode = 'list';
  let categoryMapTab = null;
  let viewSwapToken = 0;
  let layoutSwapToken = 0;

  function normalizeListItems(items) {
    if (!excludeTravelLinkedFromList) return items;
    return items.filter((item) => shouldShowInGlobalCategoryList(item, collection));
  }

  function getFieldLabel(fieldName, value) {
    return getFieldOptionLabel(categoryId, fieldName, value);
  }

  function getFieldOptions(fieldName) {
    return getCategoryFieldOptions(categoryId, fieldName);
  }

  function getAvailableFilterOptions(fieldName, items = allItems) {
    return buildFieldFilterOptions({
      items,
      fieldName,
      getFieldLabel,
      categoryId,
    });
  }

  function pruneActiveFilters() {
    const patch = {};
    let changed = false;

    for (const key of filterFieldKeys) {
      const available = new Set(getAvailableFilterOptions(key).map((opt) => opt.value));
      const values = (activeFilters[key] || []).filter((value) => available.has(value));
      if (values.length !== (activeFilters[key]?.length || 0)) {
        patch[key] = values;
        changed = true;
      }
    }

    if (changed) {
      activeFilters = { ...activeFilters, ...patch };
    }
  }

  function filtersAreActive() {
    if (searchQuery.trim()) return true;
    if (activeFilters.status !== 'all' && !filterBadgeExcludeKeys.includes('status')) return true;
    if ('progress' in filterDefaults && activeFilters.progress && activeFilters.progress !== 'all') return true;
    return filterFieldKeys.some((key) => (activeFilters[key]?.length || 0) > 0);
  }

  function matchesSearchQuery(item) {
    if (!searchKeys?.length || !searchQuery.trim()) return true;

    const query = normalizeSearchText(searchQuery);
    const haystack = searchKeys
      .map((key) => normalizeSearchText(item[key]))
      .filter(Boolean)
      .join(' ');

    return haystack.includes(query);
  }

  function getFilterState() {
    const state = {
      status: activeFilters.status || 'all',
      sort: currentSort,
      layout: listLayoutMode,
    };
    if ('progress' in filterDefaults) {
      state.progress = activeFilters.progress || filterDefaults.progress || 'all';
    }
    for (const key of filterFieldKeys) {
      state[key] = activeFilters[key] || [];
    }
    return state;
  }

  function applyFilters(items, { statusOverride = null } = {}) {
    let result = items;

    const status = statusOverride ?? activeFilters.status ?? 'all';

    if (filterByStatus) {
      result = filterByStatus(result, status, { viewerUid: currentUserUid });
    } else if (status === 'todo') {
      result = result.filter((item) => !item.done);
    } else if (status === 'done') {
      result = result.filter((item) => item.done);
    }

    if ('progress' in filterDefaults) {
      const progress = activeFilters.progress ?? filterDefaults.progress;
      if (progress === 'todo') result = result.filter((item) => !item.done);
      else if (progress === 'done') result = result.filter((item) => item.done);
    }

    return result.filter((item) => {
      if (!matchesSearchQuery(item)) return false;

      for (const key of filterFieldKeys) {
        const values = activeFilters[key] || [];
        if (values.length && (!item[key] || !values.includes(item[key]))) {
          return false;
        }
      }
      return true;
    });
  }

  function getFilteredItems() {
    return applyFilters(allItems);
  }

  function getItemsForAuthorStatus(status) {
    return applyFilters(allItems, { statusOverride: status });
  }

  function getListViewportEl() {
    if (dom.viewportId) {
      return document.getElementById(dom.viewportId);
    }
    return document.getElementById(dom.listPanelId)?.closest('.act-map-viewport') || null;
  }

  function collectLayoutListIds(panelConfig) {
    if (!panelConfig?.layoutPanels) return panelConfig?.listId ? [panelConfig.listId] : [];
    return Object.values(panelConfig.layoutPanels).map((entry) => entry.listId);
  }

  function getListElements() {
    if (authorPanels) {
      return Object.values(authorPanels)
        .flatMap((panel) => collectLayoutListIds(panel).map((listId) => document.getElementById(listId)))
        .filter(Boolean);
    }
    if (dom.layoutPanels) {
      return Object.values(dom.layoutPanels)
        .map((panel) => document.getElementById(panel.listId))
        .filter(Boolean);
    }
    const listEl = document.getElementById(dom.listId);
    return listEl ? [listEl] : [];
  }

  function getActiveLayoutContext() {
    if (authorPanels) {
      const panel = authorPanels[activeFilters.status];
      if (!panel?.layoutPanels) return null;
      return {
        viewport: document.getElementById(panel.layoutViewportId),
        panels: panel.layoutPanels,
      };
    }
    if (dom.layoutPanels) {
      return {
        viewport: document.getElementById(dom.layoutViewportId),
        panels: dom.layoutPanels,
      };
    }
    return null;
  }

  function renderListForLayoutConfig(items, panelConfig, { animate = false, authorStatus = null } = {}) {
    if (panelConfig.layoutPanels) {
      for (const layoutPanel of Object.values(panelConfig.layoutPanels)) {
        renderList(items, {
          animate,
          listId: layoutPanel.listId,
          authorStatus,
          layout: layoutPanel.layout,
        });
      }
      return;
    }

    renderList(items, {
      animate,
      listId: panelConfig.listId,
      authorStatus,
    });
  }

  function clearLayoutLists(panelConfig) {
    for (const listId of collectLayoutListIds(panelConfig)) {
      const listEl = document.getElementById(listId);
      if (listEl) listEl.innerHTML = '';
    }
  }

  function refreshActiveLayoutLists({ animate = false } = {}) {
    if (authorPanels) {
      const panel = authorPanels[activeFilters.status];
      if (!panel) return;
      renderListForLayoutConfig(getItemsForAuthorStatus(activeFilters.status), panel, {
        animate,
        authorStatus: activeFilters.status,
      });
      return;
    }

    if (dom.layoutPanels) {
      renderListForLayoutConfig(sortItems(getFilteredItems()), dom, { animate });
    }
  }

  function getAuthorPanelEl(status) {
    const panel = authorPanels?.[status];
    return panel ? document.getElementById(panel.panelId) : null;
  }

  function syncAuthorPanelState() {
    if (!authorPanels) return;

    const activeStatus = activeFilters.status;
    resetViewSwap(getListViewportEl());

    for (const status of Object.keys(authorPanels)) {
      const el = getAuthorPanelEl(status);
      if (!el) continue;
      const isActive = status === activeStatus;
      el.classList.toggle('is-active', isActive);
      el.toggleAttribute('hidden', !isActive);
      el.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    }
  }

  function sortItems(items, sortId = currentSort) {
    const copy = [...items];

    if (sortId === 'alpha') {
      return copy.sort((a, b) => (a[titleKey] || '').localeCompare(b[titleKey] || '', 'fr', { sensitivity: 'base' }));
    }

    if (sortId === 'price-asc' || sortId === 'price-desc') {
      const dir = sortId === 'price-asc' ? 1 : -1;
      return copy.sort((a, b) => compareItemsByPrice(a, b, dir));
    }

    return copy;
  }

  function mountListToolbar() {
    const toolbar = document.getElementById('act-list-toolbar');
    if (!toolbar) return;

    toolbar.innerHTML = renderListToolbarHtml({
      filterAriaLabel: labels.filterToolbarAria,
      quickFilterLabel: labels.statusDone,
      escapeHtml,
    });
    syncListLayoutUi();
    syncQuickFilterButton();
  }

  function getDoneFilterKey() {
    return 'progress' in filterDefaults ? 'progress' : 'status';
  }

  function syncQuickFilterButton() {
    const btn = document.getElementById('act-quick-filter-btn');
    if (!btn) return;
    const key = getDoneFilterKey();
    const showingDone = (activeFilters[key] || filterDefaults[key]) === 'done';
    const doneLabel = labels.statusDone || 'Terminés';
    btn.classList.toggle('is-active', showingDone);
    btn.setAttribute('aria-pressed', showingDone ? 'true' : 'false');
    btn.setAttribute(
      'aria-label',
      showingDone ? 'Revenir aux éléments en cours' : `Afficher : ${doneLabel}`,
    );
  }

  function toggleQuickDoneFilter() {
    const key = getDoneFilterKey();
    const current = activeFilters[key] || filterDefaults[key] || 'todo';
    const next = current === 'done' ? (filterDefaults[key] || 'todo') : 'done';
    if (next === current) return;
    activeFilters = { ...activeFilters, [key]: next };
    refreshListView({ animateFilterChange: true });
    persistListSettings();
  }

  function syncListLayoutButtons() {
    const listBtn = document.getElementById('act-layout-list-btn');
    const gridBtn = document.getElementById('act-layout-grid-btn');
    listBtn?.classList.toggle('is-active', listLayoutMode === 'list');
    gridBtn?.classList.toggle('is-active', listLayoutMode === 'grid');
    listBtn?.setAttribute('aria-pressed', listLayoutMode === 'list' ? 'true' : 'false');
    gridBtn?.setAttribute('aria-pressed', listLayoutMode === 'grid' ? 'true' : 'false');
  }

  function syncListLayoutPanelState() {
    const layoutCtx = getActiveLayoutContext();
    if (!layoutCtx?.viewport || !layoutCtx.panels) return;

    const inactiveMode = listLayoutMode === 'list' ? 'grid' : 'list';
    const activePanel = document.getElementById(layoutCtx.panels[listLayoutMode].panelId);
    const inactivePanel = document.getElementById(layoutCtx.panels[inactiveMode].panelId);

    resetViewSwap(layoutCtx.viewport);
    activePanel?.classList.add('is-active');
    activePanel?.removeAttribute('hidden');
    activePanel?.setAttribute('aria-hidden', 'false');
    inactivePanel?.classList.remove('is-active');
    inactivePanel?.setAttribute('hidden', '');
    inactivePanel?.setAttribute('aria-hidden', 'true');
  }

  function syncListLayoutUi() {
    syncListLayoutButtons();
    syncListLayoutPanelState();
  }

  async function setListLayoutMode(mode) {
    if (mode !== 'list' && mode !== 'grid') return;
    if (listLayoutMode === mode) return;

    const previousMode = listLayoutMode;
    listLayoutMode = mode;
    syncListLayoutButtons();

    const layoutCtx = getActiveLayoutContext();
    if (!layoutCtx?.viewport || !layoutCtx.panels) {
      persistListSettings();
      return;
    }

    const outgoing = document.getElementById(layoutCtx.panels[previousMode].panelId);
    const incoming = document.getElementById(layoutCtx.panels[mode].panelId);
    const token = ++layoutSwapToken;
    const shouldAnimate = listViewMode === 'list' && outgoing && incoming && !renderListGroups;

    if (renderListGroups) {
      outgoing?.querySelectorAll('.act-list-group[data-group-id]').forEach((group) => {
        const twin = incoming?.querySelector(
          `.act-list-group[data-group-id="${CSS.escape(group.dataset.groupId)}"]`,
        );
        if (!twin) return;
        const collapsed = group.classList.contains('is-collapsed');
        twin.classList.toggle('is-collapsed', collapsed);
        twin.querySelectorAll('[data-group-toggle]').forEach((btn) => {
          btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        });
        const panel = twin.querySelector('.act-list-group-items');
        if (!panel) return;
        panel._travelReveal?.cancel();
        panel.style.height = '';
        panel.inert = collapsed;
        panel.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
      });
    } else {
      refreshActiveLayoutLists();
    }

    if (!shouldAnimate) {
      await swapViewPanels({
        viewport: layoutCtx.viewport,
        outgoing,
        incoming,
        mode: 'expand-incoming',
        animate: false,
      });
      persistListSettings();
      return;
    }

    await swapViewPanels({
      viewport: layoutCtx.viewport,
      outgoing,
      incoming,
      mode: 'expand-incoming',
      animate: true,
      isStale: () => token !== layoutSwapToken,
    });

    if (token !== layoutSwapToken) return;
    persistListSettings();
  }

  function syncMapPanelLayout() {
    if (listViewMode !== 'map' || !mapTabOptions) return;
    categoryMapTab?.resize?.();
  }

  /** Réinitialise la hauteur du viewport après un re-render (filtres, tri…) pour éviter un scroll fantôme. */
  function syncViewportLayoutAfterListChange() {
    resetViewSwap(getListViewportEl());
    resetViewSwap(getActiveLayoutContext()?.viewport);
  }

  function applyViewModeDomState({
    isList,
    listPanel,
    mapPanel,
    listBtn,
    mapBtn,
    pageRoot,
    nextMode,
  }) {
    listBtn.classList.toggle('is-active', isList);
    listBtn.setAttribute('aria-selected', isList ? 'true' : 'false');
    mapBtn.classList.toggle('is-active', !isList);
    mapBtn.setAttribute('aria-selected', !isList ? 'true' : 'false');
    pageRoot?.classList.toggle('is-map-view', nextMode === 'map' && !!mapTabOptions);
    listPanel.classList.toggle('is-active', isList);
    mapPanel.classList.toggle('is-active', !isList);
    listPanel.toggleAttribute('hidden', !isList);
    mapPanel.toggleAttribute('hidden', isList);
    listPanel.setAttribute('aria-hidden', isList ? 'false' : 'true');
    mapPanel.setAttribute('aria-hidden', !isList ? 'false' : 'true');
  }

  function resetViewSwapClasses(viewport) {
    resetViewSwap(viewport);
  }

  async function finishMapViewEnter() {
    categoryMapTab?.init(getFilterState());
    await nextFrame();
    syncMapPanelLayout();
  }

  async function setViewMode(mode, { animate = true } = {}) {
    const nextMode = mode === 'map' ? 'map' : 'list';

    const listPanel = document.getElementById(dom.listPanelId);
    const mapPanel = document.getElementById(dom.mapPanelId);
    const listBtn = document.getElementById(dom.viewListBtnId);
    const mapBtn = document.getElementById(dom.viewMapBtnId);
    if (!listPanel || !mapPanel || !listBtn || !mapBtn) return;
    if (listViewMode === nextMode) return;

    const isList = nextMode === 'list';
    const viewport = getListViewportEl();
    const pageRoot = document.querySelector(`.${pageRootClass}`);
    const token = ++viewSwapToken;

    listViewMode = nextMode;

    if (!animate) {
      resetViewSwapClasses(viewport);
      applyViewModeDomState({
        isList,
        listPanel,
        mapPanel,
        listBtn,
        mapBtn,
        pageRoot,
        nextMode,
      });
      if (nextMode === 'map') {
        await finishMapViewEnter();
      }
      return;
    }

    const outgoing = isList ? mapPanel : listPanel;
    const incoming = isList ? listPanel : mapPanel;

    listBtn.classList.toggle('is-active', isList);
    listBtn.setAttribute('aria-selected', isList ? 'true' : 'false');
    mapBtn.classList.toggle('is-active', !isList);
    mapBtn.setAttribute('aria-selected', !isList ? 'true' : 'false');

    if (!isList && mapTabOptions) {
      pageRoot?.classList.add('is-map-view');
    }

    await swapViewPanels({
      viewport,
      outgoing,
      incoming,
      mode: isList ? 'expand-incoming' : 'lock-outgoing',
      animate: true,
      isStale: () => token !== viewSwapToken,
    });
    if (token !== viewSwapToken) return;

    if (isList) {
      pageRoot?.classList.remove('is-map-view');
    }

    if (nextMode === 'map') {
      await finishMapViewEnter();
    }
  }

  function updateListSub(count, total = allItems.length) {
    const subEl = document.getElementById(subTitleElId);
    if (!subEl) return;

    const filtersActive = filtersAreActive();

    if (!count) {
      if (!filtersActive && !useTodoHeaderSubtitle && labels.headerEmpty) {
        subEl.textContent = labels.headerEmpty;
      } else {
        subEl.textContent = filtersActive
          ? 'Aucun résultat pour ces filtres'
          : (labels.listEmptySub || 'Votre liste complète');
      }
      return;
    }

    if (filtersActive && count !== total) {
      subEl.textContent = labels.countFiltered
        ? labels.countFiltered(count, total)
        : `${count} ${count > 1 ? labels.countPlural : labels.countSingular} sur ${total}`;
      return;
    }

    const word = count > 1 ? labels.countPlural : labels.countSingular;
    subEl.textContent = `${count} ${word} enregistrée${count > 1 ? 's' : ''}`;
  }

  function applyListSettings(settings) {
    if (settings.sort && sortOptions.some((opt) => opt.id === settings.sort)) {
      currentSort = settings.sort;
    }

    const nextFilters = { ...filterDefaults };
    for (const key of filterFieldKeys) {
      nextFilters[key] = settings[key] || [];
    }
    if (statusFilterOptions.some((opt) => opt.value === settings.status)) {
      nextFilters.status = settings.status;
    }
    if ('progress' in filterDefaults && ['all', 'todo', 'done'].includes(settings.progress)) {
      nextFilters.progress = settings.progress;
    }

    activeFilters = nextFilters;

    if (typeof settings.search === 'string') {
      searchQuery = settings.search;
    }

    if (settings.layout === 'grid' || settings.layout === 'list') {
      listLayoutMode = settings.layout;
    }

    refreshListView({ animateFilterChange: true });
    persistListSettings();
  }

  function resetListSettings() {
    currentSort = 'alpha';
    activeFilters = { ...filterDefaults };
    searchQuery = '';
    refreshListView({ animateFilterChange: true });
    persistListSettings();
  }

  function setSearchQuery(nextQuery) {
    searchQuery = String(nextQuery || '');
    refreshListView();
    persistListSettings();
  }

  function setStatusFilter(nextStatus) {
    if (!statusFilterOptions.some((opt) => opt.value === nextStatus)) return;

    const prevStatus = activeFilters.status;
    if (prevStatus === nextStatus) return;

    activeFilters = { ...activeFilters, status: nextStatus };

    if (authorPanels) {
      const viewport = getListViewportEl();
      const outgoing = getAuthorPanelEl(prevStatus);
      const incoming = getAuthorPanelEl(nextStatus);
      const token = ++viewSwapToken;

      refreshListView({ skipControlsSync: true, renderAllAuthorPanels: true });
      listControls?.sync?.();

      void (async () => {
        if (viewport && outgoing && incoming) {
          await swapViewPanels({
            viewport,
            outgoing,
            incoming,
            mode: 'expand-incoming',
            animate: true,
            isStale: () => token !== viewSwapToken,
          });
        }
        if (token !== viewSwapToken) return;
        updateListSub(getFilteredItems().length);
        persistListSettings();
      })();
      return;
    }

    refreshListView();
    persistListSettings();
  }

  function removePriorityFilter(value) {
    const values = (activeFilters.priorite || []).filter((entry) => entry !== value);
    if (values.length === (activeFilters.priorite?.length || 0)) return;
    activeFilters = { ...activeFilters, priorite: values };
    refreshListView();
    persistListSettings();
  }

  function getListControlsApi() {
    return {
      getFilterState,
      getSearchQuery: () => searchQuery,
      getViewerUid: () => currentUserUid,
      setSearchQuery,
      setStatus: setStatusFilter,
      removePriority: removePriorityFilter,
      getPriorityOptions: () => getAvailableFilterOptions('priorite'),
    };
  }

  function persistListSettings() {
    if (!currentUserUid) return;
    saveListPreferences(currentUserUid, categoryId, {
      ...getFilterState(),
      search: searchQuery,
      statusDefaultVersion: 2,
    });
  }

  function loadSavedListSettings(uid) {
    const saved = getListPreferences(uid, categoryId);
    if (!saved) return;

    if (saved.sort && sortOptions.some((opt) => opt.id === saved.sort)) {
      currentSort = saved.sort;
    }

    const nextFilters = { ...filterDefaults };
    for (const key of filterFieldKeys) {
      nextFilters[key] = Array.isArray(saved[key]) ? saved[key] : [];
    }
    const migratePendingDefault = filterDefaults.status === 'todo' && saved.statusDefaultVersion !== 2;
    if (!migratePendingDefault && statusFilterOptions.some((opt) => opt.value === saved.status)) {
      nextFilters.status = saved.status;
    }
    if ('progress' in filterDefaults && ['all', 'todo', 'done'].includes(saved.progress)) {
      nextFilters.progress = saved.progress;
    }

    activeFilters = nextFilters;

    if (typeof saved.search === 'string') {
      searchQuery = saved.search;
    }

    if (saved.layout === 'grid' || saved.layout === 'list') {
      listLayoutMode = saved.layout;
    }
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function getVisibleFilterListEls() {
    return getListElements().filter((listEl) => listEl.getClientRects().length > 0);
  }

  function clearFilterMotionClasses() {
    for (const listEl of getListElements()) {
      listEl.classList.remove('is-filter-motion', 'is-filter-leaving', 'is-filter-preparing');
    }
  }

  function renderFilteredLists({ renderAllAuthorPanels = false } = {}) {
    if (authorPanels) {
      const animate = !listHasAnimated;
      const activeStatus = activeFilters.status;
      for (const [status, panel] of Object.entries(authorPanels)) {
        if (renderAllAuthorPanels || status === activeStatus) {
          renderListForLayoutConfig(getItemsForAuthorStatus(status), panel, {
            animate,
            authorStatus: status,
          });
        } else {
          clearLayoutLists(panel);
        }
      }
      listHasAnimated = true;
      if (!renderAllAuthorPanels) syncAuthorPanelState();
      syncListLayoutUi();
      syncViewportLayoutAfterListChange();
      updateListSub(getFilteredItems().length);
      return;
    }

    const items = sortItems(getFilteredItems());
    const animate = !listHasAnimated;
    if (dom.layoutPanels) {
      renderListForLayoutConfig(items, dom, { animate });
    } else {
      renderList(items, { animate });
    }
    listHasAnimated = true;
    syncListLayoutUi();
    syncViewportLayoutAfterListChange();
    if (listViewMode === 'map') {
      categoryMapTab?.sync(getFilterState());
      syncMapPanelLayout();
    }
  }

  async function swapFilteredContent({ renderAllAuthorPanels = false } = {}) {
    const token = ++filterContentToken;
    const reduceMotion = prefersReducedMotion();
    const lists = getVisibleFilterListEls();

    clearFilterMotionClasses();

    if (!lists.length) {
      renderFilteredLists({ renderAllAuthorPanels });
      return;
    }

    for (const listEl of lists) {
      listEl.classList.add('is-filter-motion', 'is-filter-leaving');
    }

    await waitForTransition(lists[0], reduceMotion ? 200 : 200);
    if (token !== filterContentToken) return;

    renderFilteredLists({ renderAllAuthorPanels });

    const incoming = getVisibleFilterListEls();
    for (const listEl of incoming) {
      listEl.classList.remove('is-filter-leaving');
      listEl.classList.add('is-filter-motion', 'is-filter-preparing');
    }

    await nextFrame();
    if (token !== filterContentToken) return;

    for (const listEl of incoming) {
      listEl.classList.remove('is-filter-preparing');
    }

    await waitForTransition(incoming[0], reduceMotion ? 200 : 280);
    if (token !== filterContentToken) return;
    clearFilterMotionClasses();
  }

  function refreshListView({ skipControlsSync = false, renderAllAuthorPanels = false, animateFilterChange = false } = {}) {
    filterModal?.updateTriggerBadge();
    syncQuickFilterButton();
    if (!skipControlsSync) listControls?.sync?.();

    if (animateFilterChange && listHasAnimated) {
      void swapFilteredContent({ renderAllAuthorPanels });
      return;
    }

    filterContentToken += 1;
    clearFilterMotionClasses();
    renderFilteredLists({ renderAllAuthorPanels });
  }

  function findItemById(id) {
    return allItems.find((item) => item.id === id) || null;
  }

  function getPickableItems(items = allItems) {
    const pickedToday = new Set(getTodayPickIds(pickScope));
    return items.filter((item) => !item.done && !pickedToday.has(item.id));
  }

  const renderCtx = {
    escapeHtml,
    getFieldLabel,
    formatItemPrice: formatListItemPrice,
  };

  function renderPickResultItem(item, { period = 'today' } = {}) {
    const location = getPickLocation(item);
    return `
      <div class="act-pick-result${period !== 'today' ? ' act-pick-result--yesterday' : ''}" role="button" tabindex="0" ${itemIdAttr}="${escapeHtml(item.id)}" aria-label="Voir ${escapeHtml(item[titleKey])}">
        ${renderPickPeriodLabel(period)}
        <div class="act-list-item-head">
          <span class="cat-panel-icon url-import-preview__price-badge">${renderTypeIcon(item)}</span>
          <div class="act-list-item-body">
            <h3>${escapeHtml(item[titleKey])}</h3>
            ${renderListMeta(item, renderCtx)}
          </div>
        </div>
        ${location ? renderPickLocationLine(escapeHtml(location)) : ''}
      </div>
    `;
  }

  function renderPickIdle() {
    return renderPickCenteredMessage('Toujours pas d\'idée ?', labels.pickIdleText);
  }

  function setPickFooterState({ canRoll, label = 'Au pif !' } = {}) {
    const foot = document.getElementById('act-pick-foot');
    const btn = document.getElementById('dice-roll-btn');
    const btnLabel = document.getElementById('act-pick-btn-label');

    foot?.classList.remove('hidden');
    if (btnLabel) btnLabel.textContent = label;
    if (btn) btn.disabled = !canRoll;
  }

  function renderPickChances() {
    const el = document.getElementById('act-pick-chances');
    if (!el) return;

    const remaining = getRemainingPicks(pickScope);
    el.innerHTML = Array.from({ length: MAX_DAILY_PICKS }, (_, index) => {
      const isAvailable = index < remaining;
      return `<span class="act-pick-chance${isAvailable ? ' is-available' : ''}"></span>`;
    }).join('');
  }

  function updatePickCard() {
    if (!enablePick) return;
    const wrap = document.getElementById('act-pick-wrap');
    const inner = document.getElementById('act-pick-inner');
    const body = document.getElementById('act-pick-body');
    const quotaEl = document.getElementById('act-pick-quota');
    if (!wrap || !body) return;

    if (isRolling) return;

    const wasLoading = inner?.classList.contains('is-loading');
    inner?.classList.remove('is-loading');
    if (wasLoading) revealContentEl(inner);
    body.classList.remove('is-rolling');
    delete body.dataset.rollingPhase;
    renderPickChances();

    if (quotaEl) quotaEl.textContent = getPickQuotaLabel(pickScope);

    const pickable = getPickableItems();
    const remaining = getRemainingPicks(pickScope);
    const displayed = getDisplayedLatestPick(pickScope);
    const latest = displayed ? findItemById(displayed.id) : null;
    const pickPeriod = displayed?.period || 'today';
    const isNonTodayPick = pickPeriod !== 'today';
    const hasPending = allItems.some((item) => !item.done);

    if (!allItems.length) {
      wrap.classList.remove('hidden');
      body.innerHTML = renderPickCenteredMessage(labels.pickEmptyTitle, labels.pickEmptyText);
      setPickFooterState({ canRoll: false });
      syncPickInnerLayout();
      return;
    }

    wrap.classList.remove('hidden');

    if (!hasPending) {
      body.innerHTML = renderPickCenteredMessage(labels.pickAllDoneTitle, labels.pickAllDoneText);
      setPickFooterState({ canRoll: false });
      syncPickInnerLayout();
      return;
    }

    if (!pickable.length && canPickToday(pickScope) && hasPending) {
      body.innerHTML = latest
        ? `
          <div class="act-pick-result-wrap">
            ${renderPickResultItem(latest, { period: pickPeriod })}
            <p class="act-pick-hint">Envie d'autre chose ? C'est tout pour aujourd'hui.</p>
          </div>
        `
        : renderPickCenteredMessage('C\'est tout pour aujourd\'hui', labels.pickQuotaExhaustedText);
      setPickFooterState({ canRoll: false });
      syncPickInnerLayout();
      return;
    }

    if (latest) {
      const canRollAgain = remaining > 0 && pickable.length > 0;
      const hint = canRollAgain
        ? (isNonTodayPick ? 'Envie d\'autre chose ? Lancez le dé.' : 'Envie d\'autre chose ? Relancez le dé.')
        : 'Envie d\'autre chose ? C\'est tout pour aujourd\'hui.';
      body.innerHTML = `
        <div class="act-pick-result-wrap">
          ${renderPickResultItem(latest, { period: pickPeriod })}
          <p class="act-pick-hint">${hint}</p>
        </div>
      `;
      setPickFooterState({
        canRoll: canRollAgain,
        label: isNonTodayPick && canRollAgain ? 'Au pif !' : 'Relancer',
      });
      syncPickInnerLayout();
      return;
    }

    body.innerHTML = renderPickIdle();
    setPickFooterState({
      canRoll: pickable.length > 0 && remaining > 0,
    });
    syncPickInnerLayout();
  }

  async function rollDice() {
    const pool = getPickableItems();

    if (isRolling || !pool.length || !canPickToday(pickScope)) {
      updatePickCard();
      return;
    }

    const btn = document.getElementById('dice-roll-btn');
    const pickedItem = pool[Math.floor(Math.random() * pool.length)];
    isRolling = true;
    if (btn) btn.disabled = true;

    runPickRollAnimation({
      onComplete: async () => {
        await addTodayPick(pickedItem.id, pickScope);
        isRolling = false;
        updatePickCard();
      },
    });
  }

  function renderListItemMarkup(item, index, { animate = false } = {}) {
    const extraClasses = getItemRowClasses(item);
    const locationHtml = renderLocation(item, renderCtx);
    return `
      <li class="act-list-item${item.done ? ' act-list-item--done' : ''}${extraClasses}"${animate ? ` style="animation-delay: ${index * 40}ms"` : ''}>
        <div class="act-list-item-inner" ${itemIdAttr}="${item.id}" role="button" tabindex="0" aria-label="Voir ${escapeHtml(item[titleKey])}">
          <span class="cat-panel-accent" aria-hidden="true"></span>
          <div class="act-list-item-head">
            <span class="cat-panel-icon url-import-preview__price-badge">${renderTypeIcon(item)}</span>
            <div class="act-list-item-body">
              <h3>${escapeHtml(item[titleKey])}</h3>
              ${renderListMeta(item, renderCtx)}
            </div>
            ${renderStatusBadge(item.done, { doneLabel: labels.statusDone, todoLabel: labels.statusTodo })}
          </div>
          ${renderItemBodyExtra(item, renderCtx)}
          ${locationHtml}
        </div>
      </li>
    `;
  }

  function renderList(items, { animate = false, listId = dom.listId, authorStatus = null, layout = null } = {}) {
    const listEl = document.getElementById(listId);
    if (!listEl) return;

    const wasLoading = listEl.classList.contains('is-loading');
    listEl.classList.remove('is-loading');
    if (wasLoading) revealContentEl(listEl);

    listEl.classList.toggle('act-list--instant', !animate);
    listEl.classList.toggle('act-list--grouped', Boolean(renderListGroups));
    listEl.classList.toggle('act-list--grid', layout === 'grid' || (layout == null && listLayoutMode === 'grid'));

    if (!authorPanels || listId === dom.listId) {
      updateListSub(items.length);
    }

    if (!items.length) {
      const filtersActive = authorStatus
        ? (Boolean(searchQuery.trim()) || filterFieldKeys.some((key) => (activeFilters[key]?.length || 0) > 0))
        : filtersAreActive();

      let hasAnyForPanel = allItems.length > 0;
      if (authorStatus && filterByStatus) {
        hasAnyForPanel = filterByStatus(allItems, authorStatus, { viewerUid: currentUserUid }).length > 0;
      }

      const ctaHtml = filtersActive && hasAnyForPanel
        ? renderEmptyStateCta('Réinitialiser les filtres', 'id="act-filter-reset-inline"')
        : renderEmptyStateCta(labels.addCta, `data-add-category="${categoryId}"`);

      listEl.innerHTML = `
        <li class="act-list-empty">
          ${renderEmptyStateHtml({
            iconHtml: sidebarIcon(sidebarIconKey),
            description: filtersActive && hasAnyForPanel ? labels.emptyFiltered : labels.emptyNone,
            ctaHtml,
          })}
        </li>
      `;
      return;
    }

    const groups = renderListGroups?.(items, {
      activeFilters,
      labels,
      escapeHtml,
      viewerUid: currentUserUid,
    });

    if (groups?.length) {
      let itemIndex = 0;
      listEl.innerHTML = groups.map((group) => {
        if (group.defaultCollapsed && !seededCollapsedGroups.has(group.id)) {
          collapsedListGroups.add(group.id);
          seededCollapsedGroups.add(group.id);
        }

        const collapsed = group.collapsible && collapsedListGroups.has(group.id);
        const groupItems = group.items.map((item) => {
          const renderItem = renderGroupListItem || renderListItemMarkup;
          const markup = renderItem(item, itemIndex, { animate, escapeHtml });
          itemIndex += 1;
          return markup;
        }).join('');

        if (!groupItems && !renderGroupHead) return '';

        const headMarkup = renderGroupHead
          ? renderGroupHead(group, { collapsed, escapeHtml })
          : group.collapsible
            ? `
            <button
              type="button"
              class="act-list-group-toggle"
              data-group-toggle="${escapeHtml(group.id)}"
              aria-expanded="${collapsed ? 'false' : 'true'}"
            >
              <span class="act-list-group-label">${escapeHtml(group.label)}</span>
              <svg class="act-list-group-chevron" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6"/>
              </svg>
            </button>
          `
            : `<div class="act-list-group-head"><span class="act-list-group-label">${escapeHtml(group.label)}</span></div>`;

        const groupClass = group.groupClass ? ` ${group.groupClass}` : '';
        const travelGroup = group.groupClass?.includes('act-list-group--travel');
        const itemsHidden = collapsed && !travelGroup;

        return `
          <li class="act-list-group${groupClass}${collapsed ? ' is-collapsed' : ''}" data-group-id="${escapeHtml(group.id)}">
            ${headMarkup}
            <ul class="act-list-group-items"${itemsHidden ? ' hidden' : ''}${travelGroup && collapsed ? ' inert aria-hidden="true"' : ''}>
              ${groupItems}
            </ul>
          </li>
        `;
      }).join('');
      return;
    }

    listEl.innerHTML = items.map((item, index) => renderListItemMarkup(item, index, { animate })).join('');
  }

  function patchListRow(item) {
    let patched = false;

    for (const listEl of getListElements()) {
      const inner = listEl.querySelector(`[${itemIdAttr}="${item.id}"]`);
      const row = inner?.closest('.act-list-item');
      if (!row) continue;

      patched = true;
      row.classList.toggle('act-list-item--done', Boolean(item.done));

      const badge = row.querySelector('.act-list-status');
      if (badge) {
        badge.outerHTML = renderStatusBadge(item.done, {
          doneLabel: labels.statusDone,
          todoLabel: labels.statusTodo,
        });
      }
    }

    return patched;
  }

  function syncAllItemsFromCache() {
    const cached = getCachedItems(collection);
    if (cached) allItems = normalizeListItems(cached);
  }

  function handleItemChange(changedCollection, itemId, meta = {}) {
    if (changedCollection !== collection) {
      if (watchCollections.includes(changedCollection)) {
        refreshListView();
        updatePickCard();
        return;
      }
      loadPageData();
      return;
    }

    syncAllItemsFromCache();

    if (meta.deleted) {
      pruneActiveFilters();
      updateHeader(allItems);
      updatePickCard();

      const rows = getListElements()
        .map((listEl) => listEl.querySelector(`[${itemIdAttr}="${itemId}"]`)?.closest('.act-list-item'))
        .filter(Boolean);

      if (rows.length && !filtersAreActive()) {
        rows.forEach((row) => row.remove());
        updateListSub(getFilteredItems().length);
        if (!getFilteredItems().length) refreshListView();
      } else {
        refreshListView();
      }
      return;
    }

    if (meta.patch) {
      const item = findItemById(itemId);
      if (!item) {
        loadPageData();
        return;
      }

      updateHeader(allItems);

      if (renderListGroups || activeFilters.status !== 'all') {
        refreshListView();
        updatePickCard();
        return;
      }

      const rows = getListElements()
        .map((listEl) => listEl.querySelector(`[${itemIdAttr}="${itemId}"]`)?.closest('.act-list-item'))
        .filter(Boolean);
      const row = rows[0];
      const stillVisible = applyFilters([item]).length > 0;

      if (stillVisible && row) {
        patchListRow(item);
        updateListSub(getFilteredItems().length);
      } else {
        refreshListView();
      }

      updatePickCard();
      return;
    }

    loadPageData();
  }

  function updateHeader(items) {
    if (!useTodoHeaderSubtitle) return;

    const total = items.length;
    const todo = items.filter((item) => !item.done).length;

    let text = labels.headerEmpty;
    if (total === 0) text = labels.headerEmpty;
    else if (todo === 0) text = labels.headerAllDone;
    else if (todo === 1) text = labels.headerOneTodo;
    else text = labels.headerManyTodo(todo);

    void setPageHeaderSub(text, { animate: false });
  }

  const itemIdDatasetKey = dataAttrToDatasetKey(itemIdAttr);

  function bindEvents(signal) {
    document.getElementById('dice-roll-btn')?.addEventListener('click', rollDice, { signal });

    document.getElementById('act-pick-wrap')?.addEventListener('click', (event) => {
      const pick = event.target.closest(`.act-pick-result[${itemIdAttr}]`);
      if (!pick || !detailModal) return;
      const item = findItemById(pick.dataset[itemIdDatasetKey]);
      if (item) detailModal.open(item);
    }, { signal });

    document.getElementById(dom.viewSwitchId)?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-view]');
      if (!btn) return;
      setViewMode(btn.dataset.view);
    }, { signal });

    document.getElementById('act-filter-btn')?.addEventListener('click', async () => {
      await initCustomOptions();
      filterModal?.open();
    }, { signal });

    document.getElementById('act-quick-filter-btn')?.addEventListener('click', () => {
      toggleQuickDoneFilter();
    }, { signal });

    document.getElementById('act-layout-list-btn')?.addEventListener('click', () => {
      setListLayoutMode('list');
    }, { signal });

    document.getElementById('act-layout-grid-btn')?.addEventListener('click', () => {
      setListLayoutMode('grid');
    }, { signal });

    function animateTravelReveal(groupEl, panel, open) {
      panel._travelReveal?.cancel();
      const from = panel.getBoundingClientRect().height;
      panel.style.height = 'auto';
      const full = panel.scrollHeight;
      panel.style.height = `${from}px`;

      groupEl.classList.toggle('is-collapsed', !open);
      panel.inert = !open;
      panel.setAttribute('aria-hidden', open ? 'false' : 'true');

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const to = open ? full : 0;
      if (reduceMotion || Math.abs(to - from) < 1) {
        panel.style.height = '';
        return;
      }

      const closeEasing = getComputedStyle(document.documentElement).getPropertyValue('--ease-premium').trim()
        || 'cubic-bezier(0.22, 1, 0.36, 1)';
      const animation = panel.animate(
        [{ height: `${from}px` }, { height: `${to}px` }],
        {
          duration: open ? 680 : 520,
          easing: open ? 'cubic-bezier(0.4, 0, 0.16, 1)' : closeEasing,
          fill: 'forwards',
        },
      );
      panel._travelReveal = animation;
      animation.onfinish = () => {
        if (panel._travelReveal !== animation) return;
        animation.cancel();
        panel.style.height = '';
        panel._travelReveal = null;
      };
    }

    const listViewport = getListViewportEl();

    listViewport?.addEventListener('click', (event) => {
      const groupToggle = event.target.closest('[data-group-toggle]');
      if (groupToggle) {
        const groupId = groupToggle.dataset.groupToggle;
        const groupEl = groupToggle.closest('.act-list-group');
        const panel = groupEl?.querySelector('.act-list-group-items');
        if (!groupId || !groupEl || !panel) return;

        const willCollapse = !collapsedListGroups.has(groupId);
        if (willCollapse) collapsedListGroups.add(groupId);
        else collapsedListGroups.delete(groupId);

        groupEl.querySelectorAll('[data-group-toggle]').forEach((btn) => {
          btn.setAttribute('aria-expanded', willCollapse ? 'false' : 'true');
        });

        if (groupEl.classList.contains('act-list-group--travel')) {
          animateTravelReveal(groupEl, panel, !willCollapse);
        } else {
          groupEl.classList.toggle('is-collapsed', willCollapse);
          panel.toggleAttribute('hidden', willCollapse);
        }
        return;
      }

      const travelEmbed = event.target.closest('.travel-group-body');
      if (travelEmbed) {
        const item = resolveListItemFromRow?.(travelEmbed);
        if (item) detailModal.open(item);
        return;
      }

      if (event.target.closest('#act-filter-reset-inline')) {
        resetListSettings();
        return;
      }
      if (event.target.closest('.act-location')) return;
      const row = event.target.closest(`[${itemIdAttr}], [data-activity-id], [data-restaurant-id]`);
      if (!row || !detailModal) return;
      const item = resolveListItemFromRow?.(row) ?? findItemById(row.dataset[itemIdDatasetKey]);
      if (item) detailModal.open(item);
    }, { signal });

    listViewport?.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const row = event.target.closest(`[${itemIdAttr}], [data-activity-id], [data-restaurant-id]`);
      if (!row || !detailModal) return;
      event.preventDefault();
      const item = resolveListItemFromRow?.(row) ?? findItemById(row.dataset[itemIdDatasetKey]);
      if (item) detailModal.open(item);
    }, { signal });

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-add-category]');
      if (!trigger || !addItemModal) return;
      event.preventDefault();
      addItemModal.open(trigger.dataset.addCategory);
    }, { signal });
  }

  async function loadPageData({ force = false } = {}) {
    await initCustomOptions();

    const listElements = getListElements();
    const useCache = !force && hasCachedItems(collection);

    if (listElements.length && !useCache) {
      listElements.forEach((listEl) => {
        listEl.classList.add('is-loading');
        listEl.innerHTML = `
        <li class="skel-block skel-block--line skel-shimmer" aria-hidden="true"></li>
        <li class="skel-block skel-block--line skel-shimmer" aria-hidden="true"></li>
        <li class="skel-block skel-block--line skel-shimmer" aria-hidden="true"></li>
      `;
      });
    }

    const listEl = document.getElementById(dom.listId);
    const pickWrap = document.getElementById('act-pick-wrap');
    const pickInner = document.getElementById('act-pick-inner');

    if (pickWrap && pickInner && !useCache) {
      pickWrap.classList.remove('hidden');
      pickInner.classList.add('is-loading');
    } else if (pickWrap) {
      pickWrap.classList.remove('hidden');
    }

    const [items] = await Promise.all([
      ensureItems(collection, { force }),
      ...preloadCollections.map((name) => ensureItems(name, { force: false })),
      ...(enablePick ? [loadDailyPicks(pickScope)] : []),
    ]);

    allItems = normalizeListItems(items);
    pruneActiveFilters();
    updateHeader(allItems);
    if (enablePick) updatePickCard();
    refreshListView();
    openPlaceFromHash();
  }

  function openPlaceFromHash() {
    const place = getPlaceFromHash();
    if (!place || place.route !== getRouteFromHash() || !detailModal) return;

    const cached = findCachedItemById(place.categoryId, place.itemId);
    if (!cached) {
      clearPlaceHash();
      return;
    }

    if (categoryId === 'travels') {
      const kind = place.categoryId === 'activities'
        ? 'activity'
        : place.categoryId === 'restaurants'
          ? 'restaurant'
          : 'travel';
      detailModal.open({ ...cached, _listKind: kind });
    } else if (place.categoryId === categoryId) {
      detailModal.open(cached);
    }

    clearPlaceHash();
  }

  function destroy() {
    viewSwapToken += 1;
    layoutSwapToken += 1;
    isRolling = false;
    cleanupPickRollAnimation();
    listHasAnimated = false;
    listViewMode = 'list';
    listLayoutMode = 'list';
    categoryMapTab?.destroy();
    categoryMapTab = null;
    document.querySelector(`.${pageRootClass}`)?.classList.remove('is-map-view');
    currentSort = 'alpha';
    activeFilters = { ...filterDefaults };
    searchQuery = '';
    collapsedListGroups = new Set(defaultCollapsedGroups);
    seededCollapsedGroups = new Set();
    listControls = null;
    pageAbort?.abort();
    pageAbort = null;
    currentUserUid = null;
    filterModal?.destroy();
    filterModal = null;
    detailModal?.destroy?.();
    addItemModal?.close();
    detailModal = null;
  }

  async function init(user, { addItemModal: sharedModal } = {}) {
    destroy();
    await initCustomOptions();
    pageAbort = new AbortController();
    const { signal } = pageAbort;
    currentUserUid = user?.uid ?? null;

    getUserDisplayName(user);

    if (enablePick && new URLSearchParams(window.location.search).get('reset-pioche') === '1') {
      await resetTodayPicks(pickScope);
      const url = new URL(window.location.href);
      url.searchParams.delete('reset-pioche');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }

    addItemModal = sharedModal ?? initAddItem({
      user,
      onAdded: () => loadPageData(),
      onUpdated: () => loadPageData(),
    });

    const pageTheme = theme || getCategoryById(categoryId)?.theme || 'cyan';

    detailModal = initDetail({
      theme: pageTheme,
      onChanged: (changedCollection, itemId, meta) => handleItemChange(changedCollection, itemId, meta),
      onEdit: async (item) => {
        await detailModal.close();
        addItemModal.openEdit(item._editCategory || categoryId, item);
      },
      onMovePin: async (item) => {
        const moveCategoryId = item._editCategory || categoryId;
        await detailModal.close();
        window.location.hash = mapPlaceMoveHref(moveCategoryId, item.id, {
          from: getRouteFromHash(),
        }).slice(1);
      },
    });

    if (mapTabOptions) {
      const { createCategoryMapTab } = await import('./category-map-tab.js?v=164');
      categoryMapTab = createCategoryMapTab({
        ...mapTabOptions,
        categoryId,
        accent: MAP_ACCENT,
        itemIdAttr,
        renderPlaceIcon: renderTypeIcon,
        getPlaceTitle: (item) => item?.[titleKey] || 'Sans titre',
        getPlaceLocation: getPickLocation,
        onMarkerClick: ({ itemId }) => {
          const item = findCachedItemById(categoryId, itemId);
          if (item) detailModal.open(item);
        },
      });
    }

    mountListToolbar();
    setViewMode('list', { animate: false });

    if (mapTabOptions) {
      const syncMapLayout = () => syncMapPanelLayout();
      window.addEventListener('resize', syncMapLayout);
      pageAbort.signal.addEventListener('abort', () => {
        window.removeEventListener('resize', syncMapLayout);
      }, { once: true });
    }

    const filterHelpers = { getAvailableFilterOptions };

    filterModal = initListFilters({
      theme: pageTheme,
      title: 'Filtres',
      beforeOpen: initCustomOptions,
      defaults: { status: 'all', sort: 'alpha', ...filterDefaults },
      sections: getFilterSections(filterHelpers),
      getState: getFilterState,
      onApply: applyListSettings,
      badgeExcludeSectionIds: filterBadgeExcludeKeys,
    });

    if (listControlsMount) {
      listControls = listControlsMount(getListControlsApi(), signal) || null;
    }

    bindEvents(signal);
    loadSavedListSettings(user?.uid);
    syncAuthorPanelState();
    listControls?.sync?.();
    filterModal.updateTriggerBadge();
    loadPageData();
  }

  return {
    init,
    destroy,
    refresh: loadPageData,
  };
}
