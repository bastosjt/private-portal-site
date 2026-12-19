import { escapeHtml } from '../lib/escape-html.js?v=159';
import { renderNavIcon } from '../lib/lucide-icon.js?v=159';

const DESKTOP_MQ = '(min-width: 901px)';

function getPageContentRoot() {
  return document.querySelector('#page-root .page-content');
}

export function syncPageIntro(title = '', sub = '', { showBack = false, backLabel = 'Retour', onBack } = {}) {
  const main = getPageContentRoot();
  if (!main) return;

  const showIntro = showBack && window.matchMedia(DESKTOP_MQ).matches;

  if (!showIntro) {
    main.querySelector('.page-intro')?.remove();
    return;
  }

  let intro = main.querySelector('.page-intro');
  if (!intro) {
    intro = document.createElement('header');
    intro.className = 'page-intro';
    main.insertBefore(intro, main.firstChild);
  }

  const theme = main.dataset.theme || '';
  if (theme) intro.dataset.theme = theme;
  else intro.removeAttribute('data-theme');

  const backHtml = showBack
    ? `<button type="button" class="page-intro-back" aria-label="${escapeHtml(backLabel)}">
        <span class="page-intro-back-icon" aria-hidden="true">${renderNavIcon('chevron-left', { strokeWidth: 2, width: 18, height: 18 })}</span>
        <span>${escapeHtml(backLabel)}</span>
      </button>`
    : '';

  intro.innerHTML = backHtml;

  intro.querySelector('.page-intro-back')?.addEventListener('click', () => {
    if (typeof onBack === 'function') onBack();
  });
}

export function clearPageIntro() {
  getPageContentRoot()?.querySelector('.page-intro')?.remove();
}
