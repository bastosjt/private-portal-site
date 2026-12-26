import { BASE_THEME } from '../../config.js?v=165';
import { EXPLORER_PAGE_SECTION_HTML } from '../../ui/explorer-section.js?v=160';

export const EXPLORER_VIEW_HTML = `
  <main class="page-content explorer-page home-page" data-theme="${BASE_THEME}">
    ${EXPLORER_PAGE_SECTION_HTML}
  </main>
`;
