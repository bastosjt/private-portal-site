import { cuisineLabelForRestaurantType } from '../../lib/options-labels.js?v=159';

function metaPartLabel(part) {
  if (!part) return '';
  return typeof part === 'string' ? part : part.label || '';
}

/** Ligne meta « champ · champ » dans une liste. Une part `{ label, variant }` peut être stylée à part. */
export function createDotJoinedListMetaRenderer({ getParts, fallback = '' }) {
  function getMetaLine(item, ctx) {
    const parts = getParts(item, ctx).map(metaPartLabel).filter(Boolean);
    return parts.join(' · ') || fallback;
  }

  function renderListMeta(item, ctx) {
    const parts = getParts(item, ctx)
      .map((part) => {
        const label = metaPartLabel(part);
        if (!label) return null;
        const variant = typeof part === 'object' && part?.variant ? part.variant : '';
        return { label, variant };
      })
      .filter(Boolean);
    if (!parts.length) return '';
    const html = parts.map((part) => {
      const variantClass = part.variant ? ` act-list-meta-part--${part.variant}` : '';
      return `<span class="act-list-meta-part${variantClass}">${ctx.escapeHtml(part.label)}</span>`;
    }).join('');
    return `<p class="act-list-meta">${html}</p>`;
  }

  return { getMetaLine, renderListMeta };
}

export function renderRestaurantListMeta(item, { escapeHtml, getFieldLabel }) {
  const typeLabel = item.type ? getFieldLabel('type', item.type) : 'Restaurant';
  const cuisineLabel = item.cuisine ? getFieldLabel('cuisine', item.cuisine) : '';
  const cuisine = cuisineLabel
    ? cuisineLabelForRestaurantType(item.type, typeLabel, cuisineLabel)
    : '';
  const line = cuisine ? `${typeLabel} · ${cuisine}` : typeLabel;

  return `<p class="act-list-meta">${escapeHtml(line)}</p>`;
}
