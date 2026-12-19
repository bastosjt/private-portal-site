export function formatOptionLabel(label) {
  const trimmed = String(label).trim().replace(/\s+/g, ' ');
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toLocaleUpperCase('fr') + trimmed.slice(1).toLocaleLowerCase('fr');
}

/** Adjectifs de cuisine au féminin (cuisine italienne, pas « italien »). */
const CUISINE_LABEL_FIXES = new Map([
  ['chinois', 'Chinoise'],
  ['chinoise', 'Chinoise'],
  ['francais', 'Française'],
  ['français', 'Française'],
  ['francaise', 'Française'],
  ['française', 'Française'],
  ['italien', 'Italienne'],
  ['italienne', 'Italienne'],
  ['japonais', 'Japonaise'],
  ['japonaise', 'Japonaise'],
  ['mexicain', 'Mexicaine'],
  ['mexicaine', 'Mexicaine'],
  ['thailandais', 'Thaïlandaise'],
  ['thaïlandais', 'Thaïlandaise'],
  ['thailandaise', 'Thaïlandaise'],
  ['thaïlandaise', 'Thaïlandaise'],
]);

export function formatCuisineLabel(label) {
  const formatted = formatOptionLabel(label);
  const key = formatted.toLocaleLowerCase('fr');
  return CUISINE_LABEL_FIXES.get(key) || formatted;
}

const CUISINE_MASCULINE = new Map([
  ['chinoise', 'Chinois'],
  ['française', 'Français'],
  ['italienne', 'Italien'],
  ['japonaise', 'Japonais'],
  ['mexicaine', 'Mexicain'],
  ['thaïlandaise', 'Thaïlandais'],
]);

const FEMININE_RESTAURANT_TYPES = new Set(['brasserie', 'boulangerie', 'patisserie', 'fast_food']);

function isFeminineRestaurantType(typeValue, typeLabel) {
  if (FEMININE_RESTAURANT_TYPES.has(String(typeValue || ''))) return true;
  const head = String(typeLabel || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^a-z]+/)
    .find(Boolean) || '';
  return /(erie|tion|euse|iere|ee)$/.test(head);
}

/** Accorde l’adjectif de cuisine avec le type : « Café · Italien », « Brasserie · Italienne ». */
export function cuisineLabelForRestaurantType(typeValue, typeLabel, cuisineLabel) {
  const feminine = formatCuisineLabel(cuisineLabel);
  if (!feminine || isFeminineRestaurantType(typeValue, typeLabel)) return feminine;
  return CUISINE_MASCULINE.get(feminine.toLocaleLowerCase('fr')) || feminine;
}

export function sortOptionsByLabel(options) {
  return [...options].sort((a, b) =>
    (a.label || '').localeCompare(b.label || '', 'fr', { sensitivity: 'base' }),
  );
}
