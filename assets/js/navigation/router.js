import { NAV_ITEMS, SETTINGS_ITEM } from '../config.js?v=160';

export const EXPLORER_ROUTE = 'explorer';
const DEFAULT_ROUTE = 'accueil';
const VALID_ROUTES = new Set([
  ...NAV_ITEMS.map((item) => item.id),
  SETTINGS_ITEM.id,
  EXPLORER_ROUTE,
]);

export function getRouteFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (VALID_ROUTES.has(raw)) return raw;
  return DEFAULT_ROUTE;
}

export function routeHref(routeId) {
  return `#${routeId}`;
}

function parsePlaceParam(place) {
  if (!place) return null;
  const sep = place.indexOf(':');
  if (sep === -1) return null;
  const categoryId = place.slice(0, sep);
  const itemId = place.slice(sep + 1);
  if (!categoryId || !itemId) return null;
  return { categoryId, itemId };
}

export function mapPlaceHref(categoryId, itemId, { move = false, from = '' } = {}) {
  const params = new URLSearchParams();
  params.set('place', `${categoryId}:${itemId}`);
  if (move) params.set('move', '1');
  if (from && VALID_ROUTES.has(from) && from !== 'carte') params.set('from', from);
  return `#carte?${params.toString()}`;
}

export function mapPlaceMoveHref(categoryId, itemId, { from = '' } = {}) {
  return mapPlaceHref(categoryId, itemId, { move: true, from });
}

export function placeReturnHref(route, categoryId, itemId) {
  const params = new URLSearchParams();
  params.set('place', `${categoryId}:${itemId}`);
  return `#${route}?${params.toString()}`;
}

export function getMapPlaceFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [route, query] = raw.split('?');
  if (route !== 'carte' || !query) return null;

  const params = new URLSearchParams(query);
  const parsed = parsePlaceParam(params.get('place'));
  if (!parsed) return null;

  const from = params.get('from') || '';

  return {
    ...parsed,
    move: params.get('move') === '1',
    from: VALID_ROUTES.has(from) && from !== 'carte' ? from : '',
  };
}

export function getPlaceFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [route, query] = raw.split('?');
  if (!query || !VALID_ROUTES.has(route) || route === 'carte') return null;

  const parsed = parsePlaceParam(new URLSearchParams(query).get('place'));
  if (!parsed) return null;

  return { route, ...parsed };
}

export function clearPlaceHash() {
  const place = getPlaceFromHash();
  if (!place) return;
  window.history.replaceState(
    {},
    '',
    `${window.location.pathname}${window.location.search}#${place.route}`,
  );
}

export function clearMapPlaceHash() {
  if (!getMapPlaceFromHash()) return;
  window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}#carte`);
}

export function navigate(routeId, { replace = false } = {}) {
  const id = VALID_ROUTES.has(routeId) ? routeId : DEFAULT_ROUTE;
  const target = routeHref(id);

  if (window.location.hash === target) {
    return id;
  }

  const [currentRoutePart] = window.location.hash.replace(/^#\/?/, '').split('?');
  if (currentRoutePart === id) {
    window.location.hash = id;
    return id;
  }

  if (replace) {
    window.location.replace(`${window.location.pathname}${window.location.search}${target}`);
  } else {
    window.location.hash = id;
  }

  return id;
}

export function initRouter(onRouteChange) {
  const handleRoute = () => {
    onRouteChange(getRouteFromHash());
  };

  window.addEventListener('hashchange', handleRoute);

  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  const routeId = getRouteFromHash();

  if (!raw || !VALID_ROUTES.has(raw)) {
    navigate(routeId, { replace: true });
  } else {
    handleRoute();
  }

  return () => window.removeEventListener('hashchange', handleRoute);
}
