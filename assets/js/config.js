/** Date  **/
import {
  createPlaceAddressField,
  createPlaceMapsUrlField,
  createPlaceNameField,
  createTravelLocationField,
  PLACE_PRICE_FIELD,
  PLACE_TRAVEL_FIELD,
} from './lib/place-form-fields.js?v=159';

export {
  createPlaceAddressField,
  createPlaceMapsUrlField,
  createPlaceNameField,
  createTravelLocationField,
  getPlaceAddressFieldName,
  getPlaceNameField,
  getPlaceSearchField,
  isPlaceLinkedAddressField,
  PLACE_PRICE_FIELD,
  PLACE_TRAVEL_FIELD,
} from './lib/place-form-fields.js?v=159';

export const COUPLE_START_DATE = '2026-06-27';

/** Nom de l'espace et version */
export const APP_NAME = 'Our Space';
export const APP_TAGLINE = 'À nous deux';
export const APP_VERSION = '2.8.1';

/** Durée minimale du splash (ms). 0 = comportement normal. */
export const SPLASH_MIN_DURATION_MS = 0;

export function renderVersionBadgeHtml(version = APP_VERSION) {
  return `<span class="version-badge"><span class="version-badge-text">${version}</span></span>`;
}

export {
  USER_DISPLAY_NAMES,
  getUserDisplayName,
} from './lib/user-profile.js?v=159';

/** Thème de l'espace et paramètres */
export const BASE_THEME = 'base';

/** Red cherry — fond thème rouge cerise (liquid glass) */
export const RED_CHERRY = '#321208';

/** Orange — fond thème orange brûlé lisible (liquid glass) */
export const SUNSET_BG = '#8a3a0c';

/** Forêt — fond thème vert moyen naturel (liquid glass) */
export const FOREST_BG = '#1e382c';

/** Violet — fond thème violet profond (liquid glass) */
export const VIOLET_BG = '#261838';

/** Pink — fond thème rose profond (liquid glass) */
export const PINK_BG = '#381828';

/** Minuit — fond thème noir premium (liquid glass) */
export const MIDNIGHT_BG = '#0e1018';

/** Thèmes visuels de l'application (DA globale) */
export const DEFAULT_APP_THEME = 'navy';

export const APP_THEMES = [
  {
    id: 'navy',
    label: 'Navy',
    description: 'Liquid glass bleu nuit',
    themeColor: '#062045',
    chromeColor: '#0a3268',
  },
  {
    id: 'orange',
    label: 'Red Cherry',
    description: 'Liquid glass rouge cerise',
    themeColor: RED_CHERRY,
    chromeColor: '#4a1808',
  },
  {
    id: 'sunset',
    label: 'Orange',
    description: 'Liquid glass orange brûlé',
    themeColor: SUNSET_BG,
    chromeColor: '#b85014',
  },
  {
    id: 'forest',
    label: 'Vert nature',
    description: 'Liquid glass vert moyen naturel',
    themeColor: FOREST_BG,
    chromeColor: '#325040',
  },
  {
    id: 'violet',
    label: 'Violet',
    description: 'Liquid glass violet profond',
    themeColor: VIOLET_BG,
    chromeColor: '#382850',
  },
  {
    id: 'pink',
    label: 'Pink',
    description: 'Liquid glass rose profond',
    themeColor: PINK_BG,
    chromeColor: '#582840',
    hidden: true,
  },
  {
    id: 'midnight',
    label: 'Minuit',
    description: 'Liquid glass noir premium',
    themeColor: MIDNIGHT_BG,
    chromeColor: '#181c28',
  },
];

export function getSelectableAppThemes() {
  return APP_THEMES.filter((theme) => !theme.hidden);
}

export function getAppThemeChromeColor(themeId = DEFAULT_APP_THEME) {
  const id = normalizeAppTheme(themeId);
  const theme = APP_THEMES.find((entry) => entry.id === id) || APP_THEMES[0];
  return theme.chromeColor || theme.themeColor;
}

export function normalizeAppTheme(value) {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return APP_THEMES.some((theme) => theme.id === id) ? id : DEFAULT_APP_THEME;
}

/** Thème de la carte interactive */
export const MAP_THEME = 'emerald';
export const MAP_ACCENT = '#22C55E';

export const SETTINGS_THEME = BASE_THEME;

export const NAV_ITEMS = [
  {
    id: 'accueil',
    label: 'Accueil',
    href: '#accueil',
    icon: 'home',
  },
  {
    id: 'carte',
    label: 'Carte interactive',
    href: '#carte',
    icon: 'map',
    theme: 'emerald',
  },
  {
    id: 'activites',
    label: 'Activités',
    href: '#activites',
    icon: 'activity',
    theme: 'cyan',
  },
  {
    id: 'restaurants',
    label: 'Restaurants',
    href: '#restaurants',
    icon: 'restaurant',
    theme: 'rose',
  },
  {
    id: 'films',
    label: 'Films & Séries',
    href: '#films',
    icon: 'film',
    theme: 'violet',
  },
  {
    id: 'voyages',
    label: 'Voyages',
    href: '#voyages',
    icon: 'travel',
    theme: 'blue',
  },
  {
    id: 'wishlist',
    label: 'Wishlist',
    href: '#wishlist',
    icon: 'wishlist',
    theme: 'pink',
  },
  {
    id: 'decorations',
    label: 'Décorations',
    href: '#decorations',
    icon: 'plant-pot',
    theme: 'nature',
  },
];

export const SETTINGS_ITEM = {
  id: 'parametres',
  label: 'Profil',
  href: '#parametres',
  icon: 'user',
};

export const HOME_CATEGORIES = [
  {
    id: 'activities',
    label: 'Activités',
    href: '#activites',
    icon: 'activity',
    titleKey: 'nom',
    theme: 'cyan',
    addLabel: 'Ajouter une activité',
    modalTitle: 'Nouvelle activité',
    fields: [
      createPlaceMapsUrlField(),
      createPlaceNameField('Ex. Escape game, Musée…', 'localisation'),
      createPlaceAddressField('localisation', 'Adresse ou lieu', 'Commencez à taper une adresse…'),
      { name: 'categorie', label: 'Type', type: 'select', allowCustom: true },
      { name: 'tags', label: 'Tags', type: 'multiSelect', allowCustom: true, optional: true },
      { name: 'disponibilite', label: 'Dates', type: 'select', options: [
        { value: 'permanent', label: 'Aucune' },
        { value: 'a_venir', label: 'À venir' },
        { value: 'duree_limitee', label: 'Période limitée' },
      ], default: 'permanent' },
      { name: 'periode_debut', label: 'À partir du', type: 'text', placeholder: 'Ex. 1er déc. 2026', schedulePart: 'debut' },
      { name: 'periode_fin', label: 'Au', type: 'text', placeholder: 'Ex. 28 fév. 2027', schedulePart: 'fin' },
      PLACE_PRICE_FIELD,
      PLACE_TRAVEL_FIELD,
    ],
  },
  {
    id: 'restaurants',
    label: 'Restaurants',
    href: '#restaurants',
    icon: 'restaurant',
    titleKey: 'nom',
    theme: 'rose',
    addLabel: 'Ajouter un restaurant',
    modalTitle: 'Nouveau restaurant',
    fields: [
      createPlaceMapsUrlField(),
      createPlaceNameField('Ex. Le Comptoir…', 'adresse'),
      createPlaceAddressField('adresse', 'Adresse', 'Numéro, rue, ville…'),
      { name: 'type', label: 'Type', type: 'select', allowCustom: true },
      { name: 'cuisine', label: 'Type de cuisine', type: 'select', allowCustom: true, optional: true },
      { name: 'tags', label: 'Tags', type: 'multiSelect', allowCustom: true, optional: true },
      PLACE_PRICE_FIELD,
      PLACE_TRAVEL_FIELD,
    ],
  },
  {
    id: 'movies',
    label: 'Films & Séries',
    href: '#films',
    icon: 'film',
    titleKey: 'titre',
    theme: 'violet',
    addLabel: 'Ajouter un film',
    modalTitle: 'Nouveau film ou série',
    fields: [
      { name: 'titre', label: 'Titre', type: 'text', required: true, placeholder: 'Ex. Interstellar', movieSearch: true },
      { name: 'type', label: 'Type', type: 'select', allowCustom: true },
      { name: 'genre', label: 'Genre', type: 'select', allowCustom: true, optional: true },
      { name: 'genre2', label: 'Genre 2', type: 'select', allowCustom: true, optional: true, optionsField: 'genre' },
      { name: 'annee', label: 'Année', type: 'text', optional: true, placeholder: 'Ex. 2014', inputMode: 'numeric' },
      { name: 'posterPath', type: 'hidden', optional: true },
    ],
  },
  {
    id: 'travels',
    label: 'Voyages',
    href: '#voyages',
    icon: 'travel',
    titleKey: 'localisation',
    theme: 'blue',
    addLabel: 'Ajouter un voyage',
    modalTitle: 'Nouveau voyage',
    fields: [
      createPlaceMapsUrlField(),
      createTravelLocationField(),
      { name: 'type', label: 'Type', type: 'select', allowCustom: true },
      { name: 'pays', label: 'Pays', type: 'text', placeholder: 'Ex. Portugal' },
      { name: 'budget', label: 'Budget estimé', type: 'text', placeholder: 'Ex. 800' },
      { name: 'periode', label: 'Période', type: 'text', placeholder: 'Ex. Été 2026' },
      { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Idées, envies…' },
    ],
  },
  {
    id: 'wishlist',
    label: 'Wishlist',
    href: '#wishlist',
    icon: 'wishlist',
    titleKey: 'nom',
    theme: 'pink',
    addLabel: 'Ajouter à la wishlist',
    modalTitle: 'Nouvel élément',
    fields: [
      { name: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Ex. Appareil photo' },
      { name: 'prix', label: 'Prix', type: 'text', placeholder: 'Ex. 120 €' },
      { name: 'lien', label: 'Lien', type: 'url', placeholder: 'https://…' },
      { name: 'imageUrl', label: 'Photo', type: 'wishlistPhoto', optional: true },
      { name: 'priorite', label: 'Priorité', type: 'select', options: [
        { value: 'basse', label: 'Faible' },
        { value: 'moyenne', label: 'Moyenne' },
        { value: 'haute', label: 'Élevée' },
      ], default: 'moyenne' },
    ],
  },
  {
    id: 'decorations',
    label: 'Décorations',
    href: '#decorations',
    icon: 'plant-pot',
    titleKey: 'nom',
    theme: 'nature',
    addLabel: 'Ajouter une décoration',
    modalTitle: 'Nouvelle décoration',
    fields: [
      { name: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Ex. Vase en grès' },
      { name: 'type', label: 'Type', type: 'select', allowCustom: true },
      { name: 'piece', label: 'Pièce', type: 'select', allowCustom: true, optional: true, addPlaceholder: 'Nouvelle pièce…' },
      { name: 'prix', label: 'Prix', type: 'text', optional: true, placeholder: 'Ex. 45 €' },
      { name: 'lien', label: 'Lien', type: 'url', optional: true, placeholder: 'https://…' },
      { name: 'imageUrl', label: 'Photo', type: 'wishlistPhoto', optional: true },
      { name: 'notes', label: 'Notes', type: 'textarea', optional: true, placeholder: 'Matière, idée…' },
    ],
  },
];

export function getCategoryById(id) {
  return HOME_CATEGORIES.find((cat) => cat.id === id);
}
