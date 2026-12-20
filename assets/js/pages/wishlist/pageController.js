import { getCategoryById } from '../../config.js?v=160';
import { formatListItemPrice, formatPrice } from '../../lib/price-format.js?v=159';
import { renderWishlistListIcon } from './IconsType.js?v=159';
import { initWishlistDetail } from '../../ui/wishlist-detail.js?v=159';
import { initWishlistControls } from './wishlist-controls.js?v=159';
import { getCategoryStatusLabels } from '../../lib/category-status-labels.js?v=159';
import { createListPageController, DEFAULT_SORT_OPTIONS } from '../shared/listPageController.js?v=159';
import { createListPageLabels, createSortOnlyFilterSections } from '../shared/listPageBoilerplate.js?v=159';
import { createWishlistPageDom } from '../shared/listPageDom.js?v=159';
import { createDotJoinedListMetaRenderer } from '../shared/listMetaRenderers.js?v=159';
import {
  AUTHOR_FILTER_OPTIONS,
  filterWishlistByAuthor,
  getAuthorFilterOptions,
} from './wishlistAuthorFilters.js?v=159';

const WISHLIST_STATUS = getCategoryStatusLabels('wishlist');

function getWishlistPriceLabel(item, formatItemPriceFn) {
  const structured = formatItemPriceFn(item);
  if (structured) return structured;
  const raw = item.prix;
  if (raw == null || String(raw).trim() === '') return '';
  const legacy = formatPrice(raw);
  if (/^gratuit$/i.test(legacy.trim())) return '';
  return legacy;
}

const wishlistDom = createWishlistPageDom('wishlist');

const { renderListMeta: renderWishlistListMeta } = createDotJoinedListMetaRenderer({
  getParts: (item, { getFieldLabel, formatItemPrice: formatItemPriceFn }) => {
    const parts = [];
    if (item.priorite) parts.push(getFieldLabel('priorite', item.priorite));
    const priceLabel = getWishlistPriceLabel(item, formatItemPriceFn);
    if (priceLabel) parts.push({ label: priceLabel, variant: 'price' });
    return parts;
  },
});

const { init, destroy, refresh } = createListPageController({
  categoryId: 'wishlist',
  collection: 'wishlist',
  theme: getCategoryById('wishlist')?.theme || 'pink',
  dom: wishlistDom,
  authorPanels: wishlistDom.authorPanels,
  itemIdAttr: 'data-wishlist-id',
  enablePick: false,
  useTodoHeaderSubtitle: true,
  filterByStatus: filterWishlistByAuthor,
  filterBadgeExcludeKeys: ['status'],
  filterFieldKeys: ['priorite'],
  sortOptions: DEFAULT_SORT_OPTIONS,
  statusFilterOptions: AUTHOR_FILTER_OPTIONS,
  filterDefaults: { priorite: [], status: 'mine', progress: 'todo' },
  listControlsMount: (api, signal) => initWishlistControls({
    signal,
    getSegmentOptions: () => getAuthorFilterOptions(api.getViewerUid?.()),
    getFilterState: api.getFilterState,
    setAuthor: api.setStatus,
  }),
  getFilterSections: (helpers) => [
    {
      id: 'progress',
      label: 'Statut',
      mode: 'single',
      collapsible: false,
      options: [
        { value: 'all', label: 'Tout' },
        { value: 'todo', label: WISHLIST_STATUS.todo },
        { value: 'done', label: WISHLIST_STATUS.done },
      ],
    },
    ...createSortOnlyFilterSections(DEFAULT_SORT_OPTIONS, [
      { id: 'priorite', label: 'Priorité' },
    ])(helpers),
  ],
  labels: createListPageLabels({
    filterToolbarAria: 'Trier et filtrer par priorité',
    countSingular: 'envie',
    countPlural: 'envies',
    statusDone: WISHLIST_STATUS.done,
    statusTodo: WISHLIST_STATUS.todo,
    headerEmpty: 'Ajoutez vos premières envies',
    headerAllDone: 'Tout est dans la poche',
    headerOneTodo: '1 envie en attente',
    headerManyTodo: (n) => `${n} envies en attente`,
    emptyNone: 'Aucun élément dans la wishlist',
    emptyFiltered: 'Aucun élément ne correspond à ces filtres',
    addCta: 'Ajouter à la wishlist',
    pickEmptyText: '',
    pickAllDoneText: '',
    pickIdleText: '',
    pickQuotaExhaustedText: '',
    countFiltered: (count, total) => `${count} affichée${count > 1 ? 's' : ''} sur ${total}`,
    listEmptySub: 'Aucune envie pour le moment',
  }),
  sidebarIconKey: 'wishlist',
  initDetail: initWishlistDetail,
  renderTypeIcon: (item) => renderWishlistListIcon(item),
  renderListMeta: renderWishlistListMeta,
  renderLocation: () => '',
  getPickLocation: () => '',
});

export const initWishlistPage = init;
export const destroyWishlistPage = destroy;
export const refreshWishlistPage = refresh;
