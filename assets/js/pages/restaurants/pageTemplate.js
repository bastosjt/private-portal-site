import { renderListOnlyCategoryPageView } from '../shared/categoryListPageTemplate.js?v=160';

export const RESTAURANTS_VIEW_HTML = renderListOnlyCategoryPageView({
  categoryId: 'restaurants',
  prefix: 'restaurants',
  themeFallback: 'rose',
  listHeading: 'Toutes nos adresses',
});
