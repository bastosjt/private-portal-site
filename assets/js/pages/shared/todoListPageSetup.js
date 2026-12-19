import {
  createCategoryStatusFilterOptions,
  getCategoryStatusLabels,
} from '../../lib/category-status-labels.js?v=159';

export function createTodoListPageStatus(categoryId) {
  return {
    statusLabels: getCategoryStatusLabels(categoryId),
    statusFilterOptions: createCategoryStatusFilterOptions(categoryId),
  };
}
