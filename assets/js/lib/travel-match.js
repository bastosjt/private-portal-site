import { getCachedItems } from '../data/appDataCache.js?v=160';
import { getStraightLineDistanceKm } from './geo-utils.js?v=159';
import { normalizeSearchText } from './normalize-search.js?v=159';
import { getActiveTravelId } from './space-settings.js?v=160';
import { PLACE_TRAVEL_FIELD } from './place-form-fields.js?v=159';
import { setSelectFieldValue, PLACEHOLDER_OPTION_VALUE } from '../ui/select-custom.js?v=160';

/** Rayon max (km) pour lier automatiquement une activité / un restaurant à un voyage. */
export const TRAVEL_AUTO_LINK_RADIUS_KM = 1;

const TRAVEL_LINK_CATEGORY_IDS = new Set(['activities', 'restaurants']);

function hasValidCoords(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng);
}

function parseCoords(lat, lng) {
  const parsedLat = lat != null ? Number(lat) : null;
  const parsedLng = lng != null ? Number(lng) : null;
  if (!hasValidCoords(parsedLat, parsedLng)) return null;
  return { lat: parsedLat, lng: parsedLng };
}

function getTravelCoords(travel) {
  return parseCoords(travel?.latitude, travel?.longitude);
}

function collectPlaceTexts(place = {}) {
  return [
    place.name,
    place.address,
    place.city,
    place.country,
    place.label,
  ].filter(Boolean);
}

function getAddressSegments(text) {
  return String(text || '')
    .split(',')
    .map((part) => normalizeSearchText(part))
    .filter((part) => part.length >= 3);
}

function textMatchesTravel(placeTexts, travel) {
  const travelLoc = normalizeSearchText(travel?.localisation);
  if (travelLoc.length < 3) return false;

  const combined = normalizeSearchText(placeTexts.join(' '));
  if (combined.includes(travelLoc)) return true;

  const segments = placeTexts.flatMap((text) => getAddressSegments(text));
  return segments.some((segment) => {
    if (segment.length < 3) return false;
    return segment.includes(travelLoc) || travelLoc.includes(segment);
  });
}

function compareTravelCandidates(a, distA, b, distB) {
  const distanceA = Number.isFinite(distA) ? distA : Infinity;
  const distanceB = Number.isFinite(distB) ? distB : Infinity;
  if (distanceA !== distanceB) return distanceA - distanceB;

  const activeId = getActiveTravelId();
  if (a.id === activeId && b.id !== activeId) return -1;
  if (b.id === activeId && a.id !== activeId) return 1;

  return (a.localisation || a.pays || '').localeCompare(b.localisation || b.pays || '', 'fr', {
    sensitivity: 'base',
  });
}

/**
 * Trouve le voyage le plus pertinent pour un lieu (≤ 1 km ou correspondance textuelle).
 */
export function findMatchingTravel({ lat, lng, placeTexts = [] } = {}) {
  const placeCoords = parseCoords(lat, lng);
  const texts = Array.isArray(placeTexts) ? placeTexts : collectPlaceTexts(placeTexts);
  const travels = getCachedItems('travels') ?? [];

  let bestTravel = null;
  let bestDistance = Infinity;

  for (const travel of travels) {
    const travelCoords = getTravelCoords(travel);
    let matched = false;
    let distance = Infinity;

    if (placeCoords && travelCoords) {
      distance = getStraightLineDistanceKm(
        [placeCoords.lng, placeCoords.lat],
        [travelCoords.lng, travelCoords.lat],
      );
      if (distance <= TRAVEL_AUTO_LINK_RADIUS_KM) {
        matched = true;
      }
    }

    if (!matched && textMatchesTravel(texts, travel)) {
      matched = true;
      if (placeCoords && travelCoords) {
        distance = getStraightLineDistanceKm(
          [placeCoords.lng, placeCoords.lat],
          [travelCoords.lng, travelCoords.lat],
        );
      }
    }

    if (!matched) continue;

    if (
      !bestTravel
      || compareTravelCandidates(travel, distance, bestTravel, bestDistance) < 0
    ) {
      bestTravel = travel;
      bestDistance = distance;
    }
  }

  return bestTravel;
}

/**
 * Pré-sélectionne le voyage associé si le select est encore vide.
 */
export function autoAssignTravelFromPlace(form, category, place) {
  if (!form || !category || !TRAVEL_LINK_CATEGORY_IDS.has(category.id)) return null;

  const travelField = category.fields.find((field) => field.name === 'travelId')
    || PLACE_TRAVEL_FIELD;
  const select = form.elements[travelField.name];
  if (!select) return null;

  const currentValue = select.value?.trim();
  if (currentValue && currentValue !== PLACEHOLDER_OPTION_VALUE) return null;

  const placeCoords = parseCoords(place?.lat, place?.lng);
  const travel = findMatchingTravel({
    lat: placeCoords?.lat,
    lng: placeCoords?.lng,
    placeTexts: collectPlaceTexts(place),
  });

  if (!travel) return null;

  const label = travel.localisation || travel.pays || 'Sans titre';
  setSelectFieldValue(form, travelField, travel.id, label, category.id);
  form.dispatchEvent(new Event('input', { bubbles: true }));
  return travel;
}
