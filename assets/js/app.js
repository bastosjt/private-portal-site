import { auth } from './firebase/config.js?v=159';
import { loadApiKeysFromFirestore, clearApiKeys } from './firebase/apiKeys.js?v=159';
import { devWarn, devError } from './lib/dev-log.js?v=159';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js';
import { login, logout } from './auth/login.js?v=159';
import { isAllowedUser } from './auth/session.js?v=159';
import { NAV_ITEMS, APP_NAME, APP_VERSION, SETTINGS_ITEM, renderVersionBadgeHtml } from './config.js?v=165';
import { initRouter } from './navigation/router.js?v=160';
import { resolveNavAction, navigateToRoute } from './navigation/nav-request.js?v=160';
import { withNavRefreshIndicator } from './navigation/nav-refresh-indicator.js?v=160';
import { renderSidebar, initSidebar, updateSidebarActive } from './ui/sidebar.js?v=160';
import { renderPageHeader, beginPageHeaderSwap, commitPageHeaderForRoute, revealPageHeader, setPageHeaderForRoute } from './ui/page-header.js?v=160';
import { renderBottomNav, initBottomNav, updateBottomNavActive } from './bottom-nav.js?v=160';
import { waitForTransition, nextFrame } from './lib/transitions.js?v=159';
import { initSplash, dismissSplash, setSplashProgress } from './ui/splash.js?v=187';
import { prefetchAppData, clearAppDataCache, scheduleBackgroundRefreshIfNeeded, onSecondaryPrefetchDone, onPrefetchProgress } from './data/appDataCache.js?v=160';
import { backfillMissingPlaceMapsLinks } from './lib/place-maps-link-backfill.js?v=160';
import { ensureMapStyles } from './lib/map-bootstrap.js?v=164';
import { ensureAppStyles } from './lib/app-styles.js?v=167';
import { initUserProfiles, clearUserProfilesCache } from './lib/user-profile.js?v=160';
import { clearSpaceSettingsCache } from './lib/space-settings.js?v=160';
import { initAppTheme, restoreSplashThemeHint, applyAuthTheme } from './lib/app-theme.js?v=160';
import { initUserLocationAtLaunch, clearUserLocationState } from './lib/user-location.js?v=160';
import { debounce } from './lib/debounce.js?v=159';
import { releaseStalePageScrollLock } from './lib/scroll-lock.js?v=159';
import { initCustomOptions } from './lib/custom-types.js?v=173';
import { startDailyPickMidnightReset } from './firebase/dailyPicks.js?v=159';
import { getPlaceholderViewHtml } from './navigation/placeholder.js?v=160';
import { EXPLORER_ROUTE, getRouteFromHash } from './navigation/router.js?v=160';

const PAGE_LOADERS = {
  accueil: () => import('./pages/accueil/index.js?v=166'),
  carte: () => import('./pages/carte/index.js?v=165'),
  activites: () => import('./pages/activites/index.js?v=160'),
  restaurants: () => import('./pages/restaurants/index.js?v=160'),
  films: () => import('./pages/films/index.js?v=160'),
  wishlist: () => import('./pages/wishlist/index.js?v=160'),
  decorations: () => import('./pages/decorations/index.js?v=163'),
  voyages: () => import('./pages/voyages/index.js?v=165'),
  parametres: () => import('./pages/parametres/index.js?v=166'),
  [EXPLORER_ROUTE]: () => import('./pages/explorer/index.js?v=160'),
};

const pageModuleCache = new Map();
let activePage = null;
let addItemModulePromise = null;
let mapWarmupModulePromise = null;

function loadPage(routeId) {
  const loader = PAGE_LOADERS[routeId];
  if (!loader) return Promise.resolve(null);
  if (!pageModuleCache.has(routeId)) {
    const pending = loader().catch((error) => {
      pageModuleCache.delete(routeId);
      throw error;
    });
    pageModuleCache.set(routeId, pending);
  }
  return pageModuleCache.get(routeId);
}

function loadAddItemModule() {
  addItemModulePromise ??= import('./ui/add-item.js?v=173');
  return addItemModulePromise;
}

function loadMapWarmup() {
  mapWarmupModulePromise ??= import('./pages/carte/map-warmup.js?v=165');
  return mapWarmupModulePromise;
}

function scheduleIdle(task, timeout = 1800) {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => { void task(); }, { timeout });
    return;
  }
  window.setTimeout(() => { void task(); }, 500);
}

let pageBackgroundPromise = null;

function loadPageBackground() {
  pageBackgroundPromise ??= import('./page-bg-gradient.js?v=160')
    .then(() => {
      window.dispatchEvent(new Event('resize'));
    })
    .catch((error) => {
      pageBackgroundPromise = null;
      devWarn(error?.message || error);
    });
  return pageBackgroundPromise;
}

function scheduleRoutePrefetch(currentRouteId) {
  const routes = Object.keys(PAGE_LOADERS)
    .filter((routeId) => routeId !== currentRouteId)
    .sort((left, right) => Number(left === 'carte') - Number(right === 'carte'));

  let index = 0;

  const loadNext = () => {
    if (index >= routes.length) return;

    if (document.hidden) {
      const resume = () => {
        if (document.hidden) return;
        document.removeEventListener('visibilitychange', resume);
        scheduleIdle(loadNext, 1600);
      };
      document.addEventListener('visibilitychange', resume);
      return;
    }

    const routeId = routes[index];
    index += 1;
    void loadPage(routeId).finally(() => {
      scheduleIdle(loadNext, 1600);
    });
  };

  scheduleIdle(loadNext, 700);
}

const PAGE_TITLES = {
  accueil: 'Accueil',
  explorer: 'Explorer',
  carte: 'Carte interactive',
  activites: 'Activités',
  restaurants: 'Restaurants',
  films: 'Films & Séries',
  voyages: 'Voyages',
  wishlist: 'Wishlist',
  decorations: 'Décorations',
  parametres: 'Profil',
};

let currentUser = null;
let currentRoute = null;
let addItemModal = null;
let stopRouter = null;
let sidebarInitialized = false;
let bottomNavInitialized = false;
let pageTransitionToken = 0;
let stopDailyPickReset = null;
let splashActive = true;
let splashHandling = false;
let tabHiddenAt = null;
let resolveBootMount;
const bootMountDone = new Promise((resolve) => {
  resolveBootMount = resolve;
});
let bootMountResolved = false;

const PAGE_TRANSITION_MS = 160; // aligné sur --duration-page-leave

const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const pageRoot = document.getElementById('page-root');
const sidebarRoot = document.getElementById('sidebar-root');
const bottomNavRoot = document.getElementById('bottom-nav-root');

let homeArrivalHeaderToken = null;

function prepareHomeArrival() {
  const headerRoot = document.getElementById('page-header-root');
  headerRoot?.classList.add('is-home-fade');
  pageRoot.classList.add('is-home-settle', 'is-page-entering-home');
  if (!headerRoot?.querySelector('.page-header')?.classList.contains('is-swapping')) {
    homeArrivalHeaderToken = beginPageHeaderSwap();
  }
}

async function playHomeArrival() {
  if (!pageRoot?.classList.contains('is-page-entering-home')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pageRoot.classList.remove('is-page-entering-home');
  } else {
    await nextFrame();
    pageRoot.classList.remove('is-page-entering-home');
  }
  if (homeArrivalHeaderToken != null) {
    revealPageHeader(homeArrivalHeaderToken);
    homeArrivalHeaderToken = null;
  }
}

function markBootMountDone() {
  if (bootMountResolved) return;
  bootMountResolved = true;
  resolveBootMount?.();
}

function setPageTitle(routeId) {
  const label = PAGE_TITLES[routeId] || APP_NAME;
  document.title = `${label} — ${APP_NAME}`;
}

function destroyCurrentView() {
  try {
    activePage?.destroy?.();
  } catch (error) {
    devWarn(error?.message || error);
  }
  activePage = null;
}

function refreshCurrentViewNow() {
  return activePage?.refresh?.();
}

const refreshCurrentView = debounce(refreshCurrentViewNow, 250);

function scrollAppToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function softRefreshCurrentRoute() {
  const overlay = document.querySelector('.add-modal-overlay');
  if (overlay && !overlay.classList.contains('hidden') && addItemModal?.close) {
    void addItemModal.close();
  }

  scrollAppToTop();

  const routeId = currentRoute ?? getRouteFromHash();
  await withNavRefreshIndicator(routeId, refreshCurrentViewNow());

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(10);
  }
}

function requestRoute(routeId) {
  if (!currentUser) {
    navigateToRoute(routeId);
    return;
  }

  const action = resolveNavAction(routeId, currentRoute ?? getRouteFromHash());

  if (action === 'refresh') {
    void softRefreshCurrentRoute();
    return;
  }

  void loadPage(routeId);
  navigateToRoute(routeId);
}

async function ensureSharedAddItem(user) {
  if (addItemModal) return addItemModal;

  const { initAddItem } = await loadAddItemModule();
  if (addItemModal) return addItemModal;

  addItemModal = initAddItem({
    user,
    onAdded: () => refreshCurrentView(),
    onUpdated: () => refreshCurrentView(),
  });

  return addItemModal;
}

async function warmMapForApp() {
  const { warmMapForApp: warm } = await loadMapWarmup();
  return warm();
}

async function startMapWarmupBackground() {
  const { startMapWarmupBackground: start } = await loadMapWarmup();
  start();
}

async function resetMapWarmup() {
  if (!mapWarmupModulePromise) return;
  const { resetMapWarmup: reset } = await mapWarmupModulePromise;
  reset();
}

function syncStaleDataIfNeeded({ hiddenDurationMs = 0 } = {}) {
  const refresh = scheduleBackgroundRefreshIfNeeded({ hiddenDurationMs });
  if (!refresh) return;

  refresh.then(() => {
    if (currentUser) refreshCurrentView();
  });
}

onSecondaryPrefetchDone(() => {
  void startMapWarmupBackground();
  if (currentUser && !splashActive) refreshCurrentView();
});

async function mountRoute(routeId) {
  if (!currentUser || !pageRoot) {
    markBootMountDone();
    return;
  }

  releaseStalePageScrollLock();

  syncStaleDataIfNeeded();

  const token = ++pageTransitionToken;
  const hasContent = pageRoot.innerHTML.trim().length > 0;
  let headerSwapToken = null;
  const pagePromise = loadPage(routeId);
  const sharedModalPromise = ensureSharedAddItem(currentUser);
  const needsMapStyles = routeId === 'accueil' || routeId === 'carte' || routeId === 'voyages';
  const mapStylesPromise = needsMapStyles
    ? ensureMapStyles().catch((error) => {
      devWarn(error?.message || error);
    })
    : Promise.resolve();

  // Chrome immédiat : la nav ne doit pas attendre la transition de contenu.
  updateSidebarActive(routeId);
  updateBottomNavActive(routeId);
  document.body.classList.toggle('route-no-fab', routeId === 'parametres' || routeId === 'carte');

  try {
  pageRoot.classList.remove('is-home-settle');
  document.getElementById('page-header-root')?.classList.add('is-home-fade');
  let leavePromise = Promise.resolve();
  if (hasContent) {
    pageRoot.classList.add('is-page-leaving');
    headerSwapToken = beginPageHeaderSwap();
    leavePromise = waitForTransition(pageRoot, PAGE_TRANSITION_MS);
  } else {
    void setPageHeaderForRoute(routeId, { animate: false });
  }

  currentRoute = routeId;
  setPageTitle(routeId);

  document.body.classList.add('app-page');
  document.body.classList.remove('auth-page');

  const finishPageEnter = async () => {
    if (!hasContent) {
      pageRoot.classList.remove('is-page-leaving', 'is-page-entering', 'is-page-entering-home');
      prepareHomeArrival();
      if (!splashActive) await playHomeArrival();
      return;
    }
    const enterClass = 'is-page-entering-home';
    document.getElementById('page-header-root')?.classList.add('is-home-fade');
    pageRoot.classList.add('is-home-settle');
    pageRoot.classList.remove('is-page-leaving', 'is-page-entering', 'is-page-entering-home');
    pageRoot.classList.add(enterClass);
    await nextFrame();
    if (token !== pageTransitionToken) return;
    pageRoot.classList.remove(enterClass);
    revealPageHeader(headerSwapToken);
  };

  const [page] = await Promise.all([pagePromise, mapStylesPromise, leavePromise]);
  if (token !== pageTransitionToken) return;
  destroyCurrentView();
  if (hasContent) commitPageHeaderForRoute(routeId);

  if (!page) {
    pageRoot.innerHTML = getPlaceholderViewHtml(routeId);
    await finishPageEnter();
    return;
  }

  activePage = page;
  pageRoot.innerHTML = page.VIEW_HTML;

  if (routeId === EXPLORER_ROUTE) {
    if (!hasContent) {
      await finishPageEnter();
      if (token !== pageTransitionToken) return;
      await page.init();
      return;
    }
    await page.init();
    if (token !== pageTransitionToken) return;
    await finishPageEnter();
    return;
  }

  await finishPageEnter();
  if (token !== pageTransitionToken) return;

  let sharedModal = null;
  try {
    sharedModal = await sharedModalPromise;
  } catch (error) {
    devWarn(error?.message || error);
  }
  if (token !== pageTransitionToken) return;

  if (routeId === 'parametres') {
    page.init(currentUser, {
      onLogout: async () => {
        await logout();
        showAuthView();
        window.location.hash = '';
      },
      onDataSynced: () => refreshCurrentView(),
      onProfileUpdated: () => refreshCurrentView(),
    });
    return;
  }

  await page.init(currentUser, { addItemModal: sharedModal });
  } catch (error) {
    devWarn(error?.message || error);
    pageRoot.classList.remove('is-page-leaving', 'is-page-entering', 'is-page-entering-home', 'is-page-entering-glass', 'is-home-settle');
    revealPageHeader(headerSwapToken);
    if (homeArrivalHeaderToken != null) {
      revealPageHeader(homeArrivalHeaderToken);
      homeArrivalHeaderToken = null;
    }
  } finally {
    markBootMountDone();
  }
}

function showAuthView({ reveal = true } = {}) {
  clearAppDataCache();
  resetMapWarmup();
  clearUserProfilesCache();
  clearSpaceSettingsCache();
  clearUserLocationState();
  destroyCurrentView();
  addItemModal?.destroy?.();
  addItemModal = null;
  stopDailyPickReset?.();
  stopDailyPickReset = null;
  stopRouter?.();
  stopRouter = null;
  currentUser = null;
  currentRoute = null;
  sidebarInitialized = false;
  bottomNavInitialized = false;

  if (!splashActive || reveal) {
    document.body.classList.add('auth-page');
    document.body.classList.remove('app-page', 'route-no-fab');
    applyAuthTheme();
  }
  clearApiKeys();
  appView?.classList.add('hidden');

  if (reveal) {
    authView?.classList.remove('hidden');
    document.title = `${APP_NAME}`;
  } else {
    authView?.classList.add('hidden');
  }
}

let showAppViewChain = Promise.resolve();

function showAppView(user, options = {}) {
  const run = showAppViewChain.then(() => mountAppView(user, options));
  showAppViewChain = run.catch(() => {});
  return run;
}

async function mountAppView(user, { reveal = true } = {}) {
  const stylesReady = ensureAppStyles().catch((error) => {
    devWarn(error?.message || error);
  });
  if (reveal || !splashActive) {
    await stylesReady;
  } else {
    void stylesReady;
  }

  void loadApiKeysFromFirestore().catch((error) => {
    devWarn(error?.message || error);
  });
  const prefetch = prefetchAppData();
  void initCustomOptions().catch((error) => {
    devWarn(error?.message || error);
  });
  void initUserProfiles(user.uid)
    .then(() => {
      if (currentUser) refreshCurrentView();
    })
    .catch((error) => {
      devWarn(error?.message || error);
    });
  void prefetch.then(async () => {
    backfillMissingPlaceMapsLinks();
    const { initApiUsageTracking } = await import('./lib/api-usage-tracker.js?v=160');
    await initApiUsageTracking();
    const { updateApiUsageMetrics } = await import('./lib/category-api-sources.js?v=160');
    updateApiUsageMetrics({ animate: false });
  }).catch((error) => {
    devWarn(error?.message || error);
  });
  if (!splashActive) initAppTheme();
  if (!splashActive) void initUserLocationAtLaunch();
  currentUser = user;
  authView?.classList.add('hidden');
  appView?.classList.remove('hidden');

  if (reveal) {
    document.body.classList.add('app-page');
    document.body.classList.remove('auth-page');
  }

  stopDailyPickReset?.();
  stopDailyPickReset = startDailyPickMidnightReset(() => {
    refreshCurrentView();
  });

  renderSidebar(sidebarRoot, { activeId: currentRoute || 'accueil' });
  renderPageHeader(document.getElementById('page-header-root'));
  void setPageHeaderForRoute(currentRoute || 'accueil', { animate: false });

  initSidebar({
    onNavigate: (routeId) => requestRoute(routeId),
  });
  sidebarInitialized = true;
  updateSidebarActive();

  renderBottomNav(bottomNavRoot, { activeId: currentRoute || 'accueil' });
  initBottomNav({
    onNavigate: (routeId) => requestRoute(routeId),
    onAdd: () => {
      void ensureSharedAddItem(currentUser)
        .then((modal) => modal?.open?.())
        .catch((error) => {
          devWarn(error?.message || error);
        });
    },
  });
  bottomNavInitialized = true;
  updateBottomNavActive(currentRoute || 'accueil');

  if (!stopRouter) {
    stopRouter = initRouter((routeId) => {
      mountRoute(routeId);
    });
  }
}

async function finishSplashForApp() {
  setSplashProgress(0.12);
  await Promise.all([
    bootMountDone,
    ensureAppStyles().catch((error) => {
      devWarn(error?.message || error);
    }),
  ]);
  setSplashProgress(1);
  document.body.classList.add('app-page');
  document.body.classList.remove('auth-page');
  initAppTheme();
  appView?.classList.remove('hidden');
  void loadPageBackground();
  const homeArrival = playHomeArrival();
  await dismissSplash();
  await homeArrival;
  splashActive = false;
  void initUserLocationAtLaunch();
  void warmMapForApp();
  void startMapWarmupBackground();
  scheduleRoutePrefetch(currentRoute || getRouteFromHash());
}

async function finishSplashForAuth() {
  setSplashProgress(0.72);
  showAuthView({ reveal: false });
  document.body.classList.add('auth-page');
  document.body.classList.remove('app-page');
  applyAuthTheme();
  authView?.classList.remove('hidden');
  document.title = `${APP_NAME}`;
  void ensureAppStyles().catch((error) => {
    devWarn(error?.message || error);
  });
  void loadPageBackground();
  await dismissSplash();
  splashActive = false;
}

async function handleInitialAuthState(user) {
  setSplashProgress(0.08);

  if (user && isAllowedUser(user)) {
    await showAppView(user, { reveal: false });
    await finishSplashForApp();
    return;
  }

  if (user && !isAllowedUser(user)) {
    await logout();
  }

  await finishSplashForAuth();
}

function setupLoginForm() {
  const form = document.getElementById('login-form');
  const errorEl = document.getElementById('error-message');
  const submitBtn = document.getElementById('submit-btn');

  if (!form) return;

  if (new URLSearchParams(window.location.search).get('error') === 'unauthorized') {
    errorEl.textContent = 'Accès non autorisé.';
    errorEl.classList.remove('hidden');
    window.history.replaceState({}, '', window.location.pathname);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.classList.add('hidden');

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (!email || !password) {
      errorEl.textContent = 'Veuillez remplir tous les champs.';
      errorEl.classList.remove('hidden');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Connexion…';

    try {
      const { user } = await login(email, password);

      if (!isAllowedUser(user)) {
        await logout();
        errorEl.textContent = 'Accès non autorisé.';
        errorEl.classList.remove('hidden');
        return;
      }

      await showAppView(user);
    } catch (err) {
      devError(err.code, err.message);

      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
        errorEl.textContent = 'Email ou mot de passe incorrect.';
      } else if (err.code === 'auth/too-many-requests') {
        errorEl.textContent = 'Trop de tentatives. Réessayez plus tard.';
      } else if (err.code === 'auth/invalid-email') {
        errorEl.textContent = 'Adresse email invalide.';
      } else {
        errorEl.textContent = 'Une erreur est survenue. Réessayez.';
      }

      errorEl.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Se connecter';
    }
  });
}

void ensureAppStyles().catch((error) => {
  devWarn(error?.message || error);
});
setupLoginForm();
restoreSplashThemeHint();
initSplash();
void loadPageBackground();

onPrefetchProgress((completed, total) => {
  if (!splashActive || !total) return;
  // Auth (~8–12 %) → prefetch ~12–82 %, cartes ~84–97 % pendant finishSplashForApp.
  setSplashProgress(0.12 + (completed / total) * 0.7);
});

const appVersionEl = document.getElementById('app-version');
if (appVersionEl) {
  appVersionEl.innerHTML = renderVersionBadgeHtml(APP_VERSION);
  appVersionEl.setAttribute('aria-label', `Version ${APP_VERSION}`);
}

onAuthStateChanged(auth, async (user) => {
  if (splashActive) {
    if (splashHandling) return;
    splashHandling = true;
    await handleInitialAuthState(user);
    return;
  }

  if (user && isAllowedUser(user)) {
    await showAppView(user);
    return;
  }

  if (user && !isAllowedUser(user)) {
    await logout();
  }

  showAuthView();
});

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || !currentUser) return;

  const routeId = link.getAttribute('href').replace(/^#\/?/, '');
  const validRoutes = new Set([...NAV_ITEMS.map((item) => item.id), SETTINGS_ITEM.id, EXPLORER_ROUTE]);
  if (!validRoutes.has(routeId)) return;

  event.preventDefault();
  requestRoute(routeId);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    tabHiddenAt = Date.now();
    return;
  }

  if (!currentUser || splashActive) {
    tabHiddenAt = null;
    return;
  }

  const hiddenDuration = tabHiddenAt ? Date.now() - tabHiddenAt : 0;
  tabHiddenAt = null;
  syncStaleDataIfNeeded({ hiddenDurationMs: hiddenDuration });
});

window.addEventListener('online', () => {
  if (!currentUser || splashActive) return;
  syncStaleDataIfNeeded();
});
