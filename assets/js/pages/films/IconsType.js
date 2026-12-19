/**
 * Icônes par type — clé = value du champ `type` (config.js movies.fields).
 */
import { Film, TvMinimalPlay } from '../../vendor/lucide-subset.mjs?v=159';
import { createTypeIconRenderer } from '../shared/createTypeIconRenderer.js?v=159';

const ICON_REGISTRY = {
  film: Film,
  tv: TvMinimalPlay,
};

const MOVIE_TYPE_ICONS = {
  film: 'film',
  serie: 'tv',
};

const { renderTypeIcon } = createTypeIconRenderer({
  iconRegistry: ICON_REGISTRY,
  typeMap: MOVIE_TYPE_ICONS,
  defaultIconKey: 'film',
  defaultIcon: Film,
});

export const renderMovieTypeIcon = renderTypeIcon;
