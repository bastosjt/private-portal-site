import { Heart } from '../../vendor/lucide-subset.mjs?v=159';
import { renderLucideIcon } from '../../lib/lucide-icon.js?v=159';
import { sanitizeImageUrl } from '../../lib/safe-url.js?v=159';
import { escapeHtml } from '../../lib/escape-html.js?v=159';

const PRIORITY_ICON_CLASS = {
  haute: 'wishlist-priority-icon--high',
  moyenne: 'wishlist-priority-icon--medium',
  basse: 'wishlist-priority-icon--low',
};

export function renderWishlistPriorityIcon(priorite, options = {}) {
  const className = PRIORITY_ICON_CLASS[priorite] || PRIORITY_ICON_CLASS.moyenne;
  const fill = priorite === 'haute' ? 'currentColor' : 'none';
  return `<span class="wishlist-priority-icon ${className}">${renderLucideIcon(Heart, { strokeWidth: 2, fill, ...options })}</span>`;
}

export function renderWishlistListIcon(item) {
  const imageUrl = sanitizeImageUrl(item.imageUrl);
  if (imageUrl) {
    return `
      <span class="wishlist-item-thumb">
        <img src="${escapeHtml(imageUrl)}" alt="" loading="lazy" decoding="async">
      </span>
    `;
  }
  return renderWishlistPriorityIcon(item.priorite);
}
