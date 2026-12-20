const LIST_TAB_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 12h18"/><path d="M3 6h18"/><path d="M3 18h18"/>
  </svg>
`;

const MAP_TAB_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/>
    <path d="M15 5.764v15"/><path d="M9 3.236v15"/>
  </svg>
`;

const MAP_EMPTY_PIN_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/>
    <circle cx="12" cy="10" r="3"/>
  </svg>
`;

/**
 * Options mapTab pour createListPageController.
 */
export function createMapTabOptions({
  prefix,
  emptyHint,
  mapListFilters,
}) {
  return {
    canvasId: `${prefix}-map-canvas`,
    emptyId: `${prefix}-map-empty`,
    placesListId: `${prefix}-map-places`,
    placesScrollId: `${prefix}-map-places-scroll`,
    controlsId: `${prefix}-map-controls`,
    emptyHint,
    mapListFilters,
  };
}

function renderListPanelMarkup(listId, { grid = false } = {}) {
  return `<ul class="act-list is-loading${grid ? ' act-list--grid' : ''}" id="${listId}"></ul>`;
}

function renderLayoutViewportMarkup({ layoutViewportId, layoutPanels }) {
  const listPanel = layoutPanels.list;
  const gridPanel = layoutPanels.grid;

  return `
            <div class="act-layout-viewport" id="${layoutViewportId}">
              <div class="act-view-panel is-active" id="${listPanel.panelId}">
                ${renderListPanelMarkup(listPanel.listId)}
              </div>
              <div class="act-view-panel" id="${gridPanel.panelId}" hidden aria-hidden="true">
                ${renderListPanelMarkup(gridPanel.listId, { grid: true })}
              </div>
            </div>
  `;
}

/**
 * Bloc liste partagé (toolbar + panneau) — même structure que restos/activités, sans onglets ni carte.
 */
export function renderListViewBlock({
  prefix,
  listPanelId,
  listId,
  listPanelAttrs = '',
  extraPanelsHtml = '',
  panelsHtml = '',
  listSub = 'Votre liste complète',
  layoutViewportId = `${prefix}-layout-viewport`,
  layoutPanels = null,
}) {
  const mapBlockId = `${prefix}-map-block`;
  const mapViewportId = `${prefix}-map-viewport`;

  const resolvedLayoutPanels = layoutPanels || {
    list: { panelId: `${prefix}-layout-list-panel`, listId, layout: 'list' },
    grid: { panelId: `${prefix}-layout-grid-panel`, listId: `${listId}-grid`, layout: 'grid' },
  };

  const listPanelContent = renderLayoutViewportMarkup({
    layoutViewportId,
    layoutPanels: resolvedLayoutPanels,
  });

  const viewportPanelsHtml = panelsHtml || `
          <div class="act-view-panel is-active" id="${listPanelId}"${listPanelAttrs}>
            ${listPanelContent}
          </div>
          ${extraPanelsHtml}`;

  return `
      <div class="act-map-block" id="${mapBlockId}">
        <div class="act-list-toolbar-wrap act-list-toolbar-wrap--sticky">
          <p class="act-list-toolbar-count" id="list-sub">${listSub}</p>
          <div class="act-list-toolbar" id="act-list-toolbar"></div>
        </div>
        <div class="act-map-viewport" id="${mapViewportId}">
          ${viewportPanelsHtml}
        </div>
      </div>
  `;
}

/**
 * Bloc liste à panneaux multiples (ex. wishlist moi / partenaire).
 */
export function renderAuthorListViewBlock({
  prefix,
  panels,
  listSub = 'Votre liste complète',
}) {
  const panelsHtml = panels.map((panel) => {
    const suffix = panel.key ? `-${panel.key}` : '';
    const layoutViewportId = `${prefix}-layout-viewport${suffix}`;
    const layoutPanels = {
      list: {
        panelId: `${prefix}-layout-list-panel${suffix}`,
        listId: panel.listId,
        layout: 'list',
      },
      grid: {
        panelId: `${prefix}-layout-grid-panel${suffix}`,
        listId: `${panel.listId}-grid`,
        layout: 'grid',
      },
    };

    return `
          <div class="act-view-panel${panel.active ? ' is-active' : ''}" id="${panel.panelId}"${panel.active ? '' : ' hidden aria-hidden="true"'}>
            ${renderLayoutViewportMarkup({ layoutViewportId, layoutPanels })}
          </div>`;
  }).join('');

  const activePanel = panels.find((panel) => panel.active) || panels[0];

  return renderListViewBlock({
    prefix,
    listPanelId: activePanel.panelId,
    listId: activePanel.listId,
    panelsHtml,
    listSub,
  });
}

export function renderListMapViewSwitch({
  viewSwitchId,
  viewListBtnId,
  viewMapBtnId,
  listPanelId,
  mapPanelId,
}) {
  return `
      <div class="act-view-switch" role="tablist" aria-label="Mode d'affichage" id="${viewSwitchId}">
        <button type="button" class="act-view-switch-btn is-active" role="tab" id="${viewListBtnId}" aria-selected="true" aria-controls="${listPanelId}" data-view="list">
          ${LIST_TAB_ICON}
          <span>Liste</span>
        </button>
        <button type="button" class="act-view-switch-btn" role="tab" id="${viewMapBtnId}" aria-selected="false" aria-controls="${mapPanelId}" data-view="map">
          ${MAP_TAB_ICON}
          <span>Carte</span>
        </button>
      </div>`;
}

/**
 * Onglets Liste/Carte + bloc filtres + panneaux liste/carte embarquée.
 */
export function renderListMapViewBlock({
  prefix,
  viewSwitchId,
  viewListBtnId,
  viewMapBtnId,
  listPanelId,
  mapPanelId,
  listId,
  mapAriaLabel,
  fitAllAriaLabel,
  emptyTitle = 'Aucune adresse géolocalisée',
  emptyHint,
  listSub = 'Votre liste complète',
  includeViewSwitch = true,
}) {
  const mapCanvasId = `${prefix}-map-canvas`;
  const mapControlsId = `${prefix}-map-controls`;
  const mapEmptyId = `${prefix}-map-empty`;
  const mapPlacesScrollId = `${prefix}-map-places-scroll`;
  const mapPlacesId = `${prefix}-map-places`;

  const mapPanelHtml = `
          <div class="act-view-panel" id="${mapPanelId}" role="tabpanel" aria-labelledby="${viewMapBtnId}" hidden aria-hidden="true">
            <div class="act-cat-panel act-cat-panel--map">
              <div class="act-category-map">
                <div class="act-category-map-body is-map-loading">
                  <div class="act-category-map-canvas" id="${mapCanvasId}" aria-label="${mapAriaLabel}"></div>
                  <div class="map-load-veil" aria-hidden="true"></div>
                  <div class="map-load-grid" aria-hidden="true"></div>
                  <div class="map-vignette" aria-hidden="true"></div>
                  <div class="act-category-map-controls map-dock hidden" id="${mapControlsId}" hidden>
                    <button type="button" class="map-dock-btn map-dock-btn--view" data-map-action="fit-all" aria-label="${fitAllAriaLabel}">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>
                      </svg>
                    </button>
                    <button type="button" class="map-dock-btn map-dock-btn--view" data-map-action="locate" aria-label="Centrer sur ma position">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <polygon points="3 11 22 2 13 21 11 13 3 11"/>
                      </svg>
                    </button>
                  </div>
                  <div class="act-map-placeholder act-category-map-empty hidden" id="${mapEmptyId}" hidden>
                    <span class="act-map-placeholder-icon" aria-hidden="true">${MAP_EMPTY_PIN_ICON}</span>
                    <p class="act-map-placeholder-title">${emptyTitle}</p>
                    <p class="act-map-placeholder-text">${emptyHint}</p>
                  </div>
                </div>
                <div class="act-category-map-places-scroll hidden" id="${mapPlacesScrollId}" hidden>
                  <ul class="act-category-map-places" id="${mapPlacesId}" role="list"></ul>
                </div>
              </div>
            </div>
          </div>`;

  return `
      ${includeViewSwitch ? renderListMapViewSwitch({
        viewSwitchId,
        viewListBtnId,
        viewMapBtnId,
        listPanelId,
        mapPanelId,
      }) : ''}
      ${renderListViewBlock({
        prefix,
        listPanelId,
        listId,
        listPanelAttrs: ` role="tabpanel" aria-labelledby="${viewListBtnId}"`,
        extraPanelsHtml: mapPanelHtml,
        listSub,
      })}
  `;
}
