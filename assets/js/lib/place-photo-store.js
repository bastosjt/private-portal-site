import { updateItem } from '../firebase/firestore.js?v=159';
import { patchCachedItem } from '../data/appDataCache.js?v=159';
import { devWarn } from './dev-log.js?v=159';

export function getItemPlacePhotoName(item) {
  return item?.placePhotoName?.trim() || null;
}

export function persistPlacePhotoName(collectionId, itemId, photoName) {
  const normalized = photoName?.trim();
  if (!collectionId || !itemId || !normalized) return Promise.resolve(false);

  return updateItem(collectionId, itemId, { placePhotoName: normalized })
    .then(() => {
      patchCachedItem(collectionId, itemId, { placePhotoName: normalized });
      return true;
    })
    .catch((err) => {
      devWarn('place photo persist:', collectionId, itemId, err);
      return false;
    });
}
