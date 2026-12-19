import { getCategoryById } from '../../config.js?v=159';
import { renderAuthorListViewBlock } from '../shared/listMapSection.js?v=159';
import {
  renderCategoryListPageView,
  renderListSection,
} from '../shared/listPageTemplate.js?v=159';
import { createWishlistPageDom } from '../shared/listPageDom.js?v=159';

const THEME = getCategoryById('decorations')?.theme || 'nature';
const dom = createWishlistPageDom('decorations');

export const DECORATIONS_VIEW_HTML = renderCategoryListPageView({
  theme: THEME,
  pageRootClass: 'activities-page decorations-page',
  includePick: false,
  listSectionHtml: renderListSection({
    listHeading: 'Toutes nos décorations',
    listSub: 'Votre liste complète',
    leadingHtml: `
      <div
        class="act-view-switch wishlist-author-switch"
        id="${dom.viewSwitchId}"
        role="radiogroup"
        aria-label="Filtrer par personne"
      ></div>
    `,
    body: `
      ${renderAuthorListViewBlock({
        prefix: 'decorations',
        panels: [
          {
            key: 'mine',
            panelId: dom.authorPanels.mine.panelId,
            listId: dom.authorPanels.mine.listId,
            active: true,
          },
          {
            key: 'partner',
            panelId: dom.authorPanels.partner.panelId,
            listId: dom.authorPanels.partner.listId,
            active: false,
          },
        ],
      })}
    `,
  }),
});
