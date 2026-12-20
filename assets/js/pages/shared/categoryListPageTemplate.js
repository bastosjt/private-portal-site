import { getCategoryById } from '../../config.js?v=160';
import { renderListMapViewBlock, renderListViewBlock } from './listMapSection.js?v=159';
import {
  renderCategoryListPageView,
  renderListSection,
} from './listPageTemplate.js?v=159';
import { createGeoListPageDom, createListOnlyPageDom } from './listPageDom.js?v=159';

export function renderMapCategoryListPageView({
  categoryId,
  prefix,
  listHeading,
  mapAriaLabel,
  fitAllAriaLabel,
  emptyHint,
  themeFallback = 'cyan',
  listSub = 'Votre liste complète',
}) {
  const dom = createGeoListPageDom(prefix);
  const theme = getCategoryById(categoryId)?.theme || themeFallback;
  const body = renderListMapViewBlock({
    prefix,
    viewSwitchId: dom.viewSwitchId,
    viewListBtnId: dom.viewListBtnId,
    viewMapBtnId: dom.viewMapBtnId,
    listPanelId: dom.listPanelId,
    mapPanelId: dom.mapPanelId,
    listId: dom.listId,
    mapAriaLabel,
    fitAllAriaLabel,
    emptyHint,
    listSub,
  });

  return renderCategoryListPageView({
    theme,
    listSectionHtml: renderListSection({ listHeading, listSub, body }),
  });
}

export function renderListOnlyCategoryPageView({
  categoryId,
  prefix,
  listHeading,
  themeFallback = 'violet',
  listSub = 'Votre liste complète',
}) {
  const dom = createListOnlyPageDom(prefix);
  const theme = getCategoryById(categoryId)?.theme || themeFallback;

  return renderCategoryListPageView({
    theme,
    listSectionHtml: renderListSection({
      listHeading,
      listSub,
      body: renderListViewBlock({
        prefix,
        listPanelId: dom.listPanelId,
        listId: dom.listId,
        listSub,
      }),
    }),
  });
}
