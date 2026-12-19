import { getCategoryById } from '../../config.js?v=159';
import { escapeHtml } from '../../lib/escape-html.js?v=159';
import { getFieldOptionLabel } from '../../lib/custom-types.js?v=159';
import { renderActivityTypeIcon } from './IconsType.js?v=159';
import { initActivityDetail } from '../../ui/activity-detail.js?v=159';
import {
  getActivityListMetaParts,
  hasActivitySchedule,
  renderActivityListTypeIcon,
} from './scheduleDisplay.js?v=159';
import { createListPageController, DEFAULT_SORT_OPTIONS } from '../shared/listPageController.js?v=159';
import {
  createListFilterSections,
  createListPageLabels,
} from '../shared/listPageBoilerplate.js?v=159';
import { createListOnlyPageDom } from '../shared/listPageDom.js?v=159';
import { createDotJoinedListMetaRenderer } from '../shared/listMetaRenderers.js?v=159';
import { createTodoListPageStatus } from '../shared/todoListPageSetup.js?v=159';

const { statusLabels: ACTIVITY_STATUS, statusFilterOptions: STATUS_FILTER_OPTIONS } =
  createTodoListPageStatus('activities');

const scheduleBadgeOptions = {
  getDisponibiliteLabel: (value) => getFieldOptionLabel('activities', 'disponibilite', value),
  escapeHtml,
  showPeriod: false,
  theme: getCategoryById('activities')?.theme || 'cyan',
};

const { renderListMeta: renderActivityListMeta } = createDotJoinedListMetaRenderer({
  fallback: 'Activité',
  getParts: (item, { getFieldLabel, formatItemPrice }) =>
    getActivityListMetaParts(item, {
      getCategorieLabel: (value) => getFieldLabel('categorie', value),
      formatItemPrice,
    }),
});

const { init, destroy, refresh } = createListPageController({
  categoryId: 'activities',
  collection: 'activities',
  pickScope: 'activities',
  theme: getCategoryById('activities')?.theme || 'cyan',
  dom: createListOnlyPageDom('activities'),
  itemIdAttr: 'data-activity-id',
  filterFieldKeys: ['categorie'],
  sortOptions: DEFAULT_SORT_OPTIONS,
  statusFilterOptions: STATUS_FILTER_OPTIONS,
  filterDefaults: { categorie: [], status: 'todo' },
  getFilterSections: createListFilterSections({
    statusOptions: STATUS_FILTER_OPTIONS,
    sortOptions: DEFAULT_SORT_OPTIONS,
    fields: [{ id: 'categorie', label: 'Type' }],
  }),
  labels: createListPageLabels({
    filterToolbarAria: 'Filtrer et trier les activités',
    countSingular: 'activité',
    countPlural: 'activités',
    statusDone: ACTIVITY_STATUS.done,
    statusTodo: ACTIVITY_STATUS.todo,
    headerEmpty: 'Ajoutez vos premières sorties',
    headerAllDone: 'Toutes vos idées sont réalisées',
    headerOneTodo: '1 idée à explorer',
    headerManyTodo: (n) => `${n} idées à explorer`,
    emptyNone: 'Aucune activité enregistrée',
    emptyFiltered: 'Aucune activité ne correspond à ces filtres',
    addCta: 'Ajouter une activité',
    pickEmptyText: 'Ajoutez des activités pour commencer.',
    pickAllDoneText: 'Toutes vos idées sont réalisées.',
    pickIdleText: 'Lancez le dé pour piocher une activité',
    pickQuotaExhaustedText: 'Vous avez pioché toutes vos idées disponibles. Revenez demain !',
  }),
  sidebarIconKey: 'activity',
  excludeTravelLinkedFromList: true,
  initDetail: initActivityDetail,
  renderTypeIcon: (item) => renderActivityListTypeIcon(item, renderActivityTypeIcon, scheduleBadgeOptions),
  renderListMeta: renderActivityListMeta,
  renderLocation: () => '',
  getItemRowClasses: (item) => (hasActivitySchedule(item) ? ' act-list-item--scheduled' : ''),
  getPickLocation: (item) => item.localisation || '',
});

export const initActivitiesPage = init;
export const destroyActivitiesPage = destroy;
export const refreshActivitiesPage = refresh;
