import { renderListOnlyCategoryPageView } from '../shared/categoryListPageTemplate.js?v=159';

export const ACTIVITIES_VIEW_HTML = renderListOnlyCategoryPageView({
  categoryId: 'activities',
  prefix: 'activities',
  themeFallback: 'cyan',
  listHeading: 'Toutes nos idées',
});
