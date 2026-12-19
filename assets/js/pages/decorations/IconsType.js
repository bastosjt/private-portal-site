import { renderNavIcon } from '../../lib/lucide-icon.js?v=159';
import { sanitizeImageUrl } from '../../lib/safe-url.js?v=159';
import { escapeHtml } from '../../lib/escape-html.js?v=159';

export function renderDecorationIcon({ width = 22, height = 22, strokeWidth = 2 } = {}) {
  return renderNavIcon('plant-pot', { strokeWidth, width, height });
}

export function renderDecorationListIcon(item) {
  const imageUrl = sanitizeImageUrl(item?.imageUrl);
  if (imageUrl) {
    return `
      <span class="wishlist-item-thumb">
        <img src="${escapeHtml(imageUrl)}" alt="" loading="lazy" decoding="async">
      </span>
    `;
  }
  return renderDecorationIcon();
}
