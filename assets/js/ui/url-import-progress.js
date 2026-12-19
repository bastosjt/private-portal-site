import { escapeHtml } from '../lib/escape-html.js?v=159';

function progressFor(steps, activeIndex) {
  const safeSteps = steps.filter(Boolean);
  const index = Math.max(0, Math.min(activeIndex, Math.max(safeSteps.length - 1, 0)));
  const progress = safeSteps.length > 1
    ? Math.round(((index + 0.35) / safeSteps.length) * 100)
    : 42;

  return {
    progress,
    label: safeSteps[index] || '',
  };
}

function renderProgressShell(label, progress) {
  return `
    <span class="url-import-preview__kicker">Analyse…</span>
    <div class="url-import-preview__inner url-import-preview__inner--loading" role="status" aria-live="polite">
      <div class="url-import-preview__skeleton" aria-hidden="true"></div>
      <div class="url-import-preview__content">
        <div class="url-import-preview__row url-import-preview__row--meta">
          <div class="url-import-progress-bar" aria-hidden="true">
            <span class="url-import-progress-bar-fill" style="width: ${progress}%"></span>
          </div>
        </div>
        <p class="url-import-preview__title" data-import-step>${escapeHtml(label)}</p>
      </div>
    </div>
  `;
}

const RESOLVE_MS = 280;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function commitUrlImportContent(currentInner, nextClassName, nextNodes, currentKicker, nextKicker) {
  delete currentInner.dataset.resolving;
  delete currentInner.dataset.resolveToken;
  currentInner.className = nextClassName;
  currentInner.replaceChildren(...nextNodes);
  if (currentKicker && nextKicker) {
    currentKicker.classList.remove('is-resolving');
    currentKicker.textContent = nextKicker.textContent;
  }
}

/** Le résultat remplace l’analyse dans le même encadré, en fondu, sans déplacer le cadre. */
export function replaceUrlImportContent(feedbackEl, html) {
  if (!feedbackEl) return;

  const fromLoading = feedbackEl.dataset.state === 'loading'
    && feedbackEl.classList.contains('is-visible');
  const currentInner = feedbackEl.querySelector('.url-import-preview__inner');

  if (!fromLoading || !currentInner || currentInner.dataset.resolving === '1') {
    feedbackEl.innerHTML = html;
    return;
  }

  const template = document.createElement('div');
  template.innerHTML = html;
  const nextInner = template.querySelector('.url-import-preview__inner');
  const nextKicker = template.querySelector('.url-import-preview__kicker');
  const currentKicker = feedbackEl.querySelector('.url-import-preview__kicker');

  if (!nextInner) {
    feedbackEl.innerHTML = html;
    return;
  }

  const nextClassName = nextInner.className;
  const nextNodes = [...nextInner.childNodes];

  if (prefersReducedMotion()) {
    commitUrlImportContent(currentInner, nextClassName, nextNodes, currentKicker, nextKicker);
    return;
  }

  const token = `${Date.now()}-${Math.random()}`;
  currentInner.dataset.resolving = '1';
  currentInner.dataset.resolveToken = token;

  const incoming = document.createElement('div');
  incoming.className = 'url-import-preview__resolve';
  incoming.append(...nextNodes);
  currentInner.append(incoming);
  currentInner.classList.add('is-resolving');

  const kickerChanged = currentKicker && nextKicker
    && currentKicker.textContent !== nextKicker.textContent;
  if (kickerChanged) {
    const outgoingText = document.createElement('span');
    outgoingText.className = 'url-import-preview__kicker-text';
    outgoingText.textContent = currentKicker.textContent;
    const incomingText = document.createElement('span');
    incomingText.className = 'url-import-preview__kicker-text is-incoming';
    incomingText.textContent = nextKicker.textContent;
    currentKicker.replaceChildren(outgoingText, incomingText);
    currentKicker.classList.add('is-resolving');
  }

  let settled = false;
  const finish = () => {
    if (settled || currentInner.dataset.resolveToken !== token) return;
    settled = true;
    commitUrlImportContent(currentInner, nextClassName, [...incoming.childNodes], currentKicker, nextKicker);
  };

  incoming.addEventListener('transitionend', (event) => {
    if (event.target !== incoming || event.propertyName !== 'opacity') return;
    finish();
  });
  window.setTimeout(finish, RESOLVE_MS + 80);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (currentInner.dataset.resolveToken !== token) return;
      currentInner.classList.add('is-resolved');
      currentKicker?.querySelector('.is-incoming')?.classList.add('is-in');
      currentKicker?.querySelector('.url-import-preview__kicker-text:not(.is-incoming)')?.classList.add('is-out');
    });
  });
}

export function mountUrlImportProgress(feedbackEl, steps, activeIndex = 0) {
  if (!feedbackEl) return () => {};

  const labels = steps.filter(Boolean);
  let currentIndex = Math.max(0, Math.min(activeIndex, Math.max(labels.length - 1, 0)));

  const render = () => {
    const { progress, label } = progressFor(labels, currentIndex);
    const stepEl = feedbackEl.querySelector('[data-import-step]');
    const fill = feedbackEl.querySelector('.url-import-progress-bar-fill');
    if (stepEl && fill) {
      stepEl.textContent = label;
      fill.style.width = `${progress}%`;
      return;
    }
    feedbackEl.innerHTML = renderProgressShell(label, progress);
  };

  render();

  return (nextIndex) => {
    if (!Number.isFinite(nextIndex)) return;
    currentIndex = Math.max(0, Math.min(nextIndex, Math.max(labels.length - 1, 0)));
    render();
  };
}
