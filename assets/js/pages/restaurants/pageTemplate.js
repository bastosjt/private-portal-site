import { renderListOnlyCategoryPageView } from '../shared/categoryListPageTemplate.js';

export const RESTAURANTS_VIEW_HTML = renderListOnlyCategoryPageView({
  categoryId: 'restaurants',
  prefix: 'restaurants',
  themeFallback: 'rose',
  listHeading: 'Toutes nos adresses',
});
