import { getCategoryById } from '../../config.js?v=160';
import { renderListMapViewBlock, renderListMapViewSwitch } from '../shared/listMapSection.js?v=164';
import {
  renderCategoryListPageView,
  renderListSection,
} from '../shared/listPageTemplate.js?v=159';

const THEME = getCategoryById('travels')?.theme || 'blue';

const VIEW_SWITCH = {
  viewSwitchId: 'voyages-view-switch',
  viewListBtnId: 'voyages-view-list',
  viewMapBtnId: 'voyages-view-map',
  listPanelId: 'voyages-list-panel',
  mapPanelId: 'voyages-map-panel',
};

const LIST_MAP_BLOCK = renderListMapViewBlock({
  prefix: 'voyages',
  ...VIEW_SWITCH,
  listId: 'voyages-list',
  mapAriaLabel: 'Carte des voyages',
  fitAllAriaLabel: 'Voir toutes les destinations',
  emptyHint: 'Ajoutez une adresse à vos voyages pour les voir ici.',
  includeViewSwitch: false,
});

export const VOYAGES_VIEW_HTML = renderCategoryListPageView({
  theme: THEME,
  pageRootClass: 'activities-page voyages-page',
  includePick: false,
  listSectionHtml: renderListSection({
    listHeading: 'Nos destinations',
    listSub: 'Activités et adresses regroupées par voyage',
    leadingHtml: renderListMapViewSwitch(VIEW_SWITCH),
    body: LIST_MAP_BLOCK,
  }),
});
