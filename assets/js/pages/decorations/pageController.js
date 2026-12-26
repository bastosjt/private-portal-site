import { getCategoryById } from '../../config.js?v=165';
import { formatPrice } from '../../lib/price-format.js?v=159';
import { renderDecorationListIcon } from './IconsType.js?v=159';
import { initDecorationDetail } from '../../ui/decoration-detail.js?v=160';
import { createListPageController, DEFAULT_SORT_OPTIONS } from '../shared/listPageController.js?v=173';
import {
  createListFilterSections,
  createListPageLabels,
} from '../shared/listPageBoilerplate.js?v=159';
import { createListOnlyPageDom } from '../shared/listPageDom.js?v=159';
import { createDotJoinedListMetaRenderer } from '../shared/listMetaRenderers.js?v=159';
import { createTodoListPageStatus } from '../shared/todoListPageSetup.js?v=159';

const { statusLabels: DECORATION_STATUS, statusFilterOptions: STATUS_FILTER_OPTIONS } =
  createTodoListPageStatus('decorations');

const SORT_OPTIONS = DEFAULT_SORT_OPTIONS.filter((opt) => opt.id === 'alpha' || opt.id === 'recent');

function getDecorationPriceLabel(item) {
  const raw = item.prix;
  if (raw == null || String(raw).trim() === '') return '';
  const label = formatPrice(raw);
  if (/^gratuit$/i.test(label.trim())) return '';
  return label;
}

const { renderListMeta: renderDecorationListMeta } = createDotJoinedListMetaRenderer({
  getParts: (item, { getFieldLabel }) => {
    const priceLabel = getDecorationPriceLabel(item);
    return [
      item.type && getFieldLabel('type', item.type),
      item.piece && getFieldLabel('piece', item.piece),
      priceLabel && { label: priceLabel, variant: 'price' },
    ];
  },
});

const { init, destroy, refresh } = createListPageController({
  categoryId: 'decorations',
  collection: 'decorations',
  theme: getCategoryById('decorations')?.theme || 'nature',
  dom: createListOnlyPageDom('decorations'),
  itemIdAttr: 'data-decoration-id',
  enablePick: false,
  useTodoHeaderSubtitle: true,
  filterFieldKeys: ['type', 'piece'],
  sortOptions: SORT_OPTIONS,
  statusFilterOptions: STATUS_FILTER_OPTIONS,
  filterDefaults: { type: [], piece: [], status: 'todo' },
  getFilterSections: createListFilterSections({
    statusOptions: STATUS_FILTER_OPTIONS,
    sortOptions: SORT_OPTIONS,
    fields: [
      { id: 'type', label: 'Type' },
      { id: 'piece', label: 'Pièce' },
    ],
  }),
  labels: createListPageLabels({
    filterToolbarAria: 'Filtrer et trier les décorations',
    countSingular: 'décoration',
    countPlural: 'décorations',
    statusDone: DECORATION_STATUS.done,
    statusTodo: DECORATION_STATUS.todo,
    headerEmpty: 'Ajoutez vos premières décorations',
    headerAllDone: 'Toutes vos décorations sont trouvées',
    headerOneTodo: '1 décoration à trouver',
    headerManyTodo: (n) => `${n} décorations à trouver`,
    emptyNone: 'Aucune décoration enregistrée',
    emptyFiltered: 'Aucune décoration ne correspond à ces filtres',
    addCta: 'Ajouter une décoration',
    pickEmptyText: '',
    pickAllDoneText: '',
    pickIdleText: '',
    pickQuotaExhaustedText: '',
    countFiltered: (count, total) => `${count} affichée${count > 1 ? 's' : ''} sur ${total}`,
    listEmptySub: 'Aucune décoration pour le moment',
  }),
  sidebarIconKey: 'plant-pot',
  initDetail: initDecorationDetail,
  renderTypeIcon: (item) => renderDecorationListIcon(item),
  renderListMeta: renderDecorationListMeta,
  renderLocation: () => '',
  getPickLocation: () => '',
});

export const initDecorationsPage = init;
export const destroyDecorationsPage = destroy;
export const refreshDecorationsPage = refresh;
