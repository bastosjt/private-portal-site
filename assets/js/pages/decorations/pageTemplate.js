import { getCategoryById } from '../../config.js?v=165';
import { renderListViewBlock } from '../shared/listMapSection.js?v=159';
import {
  renderCategoryListPageView,
  renderListSection,
} from '../shared/listPageTemplate.js?v=159';
import { createListOnlyPageDom } from '../shared/listPageDom.js?v=159';

const THEME = getCategoryById('decorations')?.theme || 'nature';
const dom = createListOnlyPageDom('decorations');

export const DECORATIONS_VIEW_HTML = renderCategoryListPageView({
  theme: THEME,
  pageRootClass: 'activities-page decorations-page',
  includePick: false,
  listSectionHtml: renderListSection({
    listHeading: 'Toutes nos décorations',
    listSub: 'Votre liste complète',
    body: renderListViewBlock({
      prefix: 'decorations',
      listPanelId: dom.listPanelId,
      listId: dom.listId,
    }),
  }),
});
