const APP_STYLESHEETS = [
  'assets/css/home.css?v=102',
  'assets/css/activities.css?v=131',
  'assets/css/item-author.css?v=8',
  'assets/css/add-item.css?v=80',
  'assets/css/settings.css?v=28',
  'assets/css/bottom-nav.css?v=45',
];

const GLASS_THEME_HREF = 'assets/css/app-glass-theme.css?v=46';

function loadStylesheet(href) {
  const existing = document.querySelector(`link[rel="stylesheet"][href="${href}"]`);
  if (existing) {
    if (existing.sheet) return Promise.resolve();
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Impossible de charger ${href}`)), { once: true });
    });
  }

  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`Impossible de charger ${href}`));

    const before = document.querySelector(`link[rel="stylesheet"][href="${GLASS_THEME_HREF}"]`);
    if (before) before.before(link);
    else document.head.appendChild(link);
  });
}

let appStylesPromise = null;

/** CSS des écrans app, hors du premier affichage splash / connexion. */
export function ensureAppStyles() {
  if (!appStylesPromise) {
    appStylesPromise = Promise.all(APP_STYLESHEETS.map((href) => loadStylesheet(href))).catch((error) => {
      appStylesPromise = null;
      throw error;
    });
  }
  return appStylesPromise;
}
