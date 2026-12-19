import { escapeHtml } from './escape-html.js?v=159';
import { deleteField } from 'https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js';
import {
  formatMoneyAmount,
  formatPrettyMoneyAmount,
  normalizeItemPrice,
  parseMoneyInput,
} from './price-format.js?v=159';

export const PRICE_FIELD_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/>
    <path d="M15 9.4a4 4 0 1 0 0 5.2"/>
    <path d="M7 12h5"/>
  </svg>
`;

export function renderPriceFieldInputWrap({ inputHtml }) {
  return `
    <div class="form-input-wrap address-field price-field">
      <span class="address-field-icon">${PRICE_FIELD_ICON}</span>
      ${inputHtml}
    </div>
  `;
}

export function renderPriceRangeField(field) {
  const id = `add-field-${field.name}`;
  const minPh = field.placeholderMin ? ` placeholder="${escapeHtml(field.placeholderMin)}"` : '';
  const maxPh = field.placeholderMax ? ` placeholder="${escapeHtml(field.placeholderMax)}"` : '';

  return `
    <div class="form-field form-field--price-range">
      <div class="form-field-label-row">
        <span class="form-field-label" id="${id}-label">${escapeHtml(field.label)}</span>
        <span class="form-field-hint">Max optionnel pour une fourchette</span>
      </div>
      <div class="form-price-range" role="group" aria-labelledby="${id}-label">
        ${renderPriceFieldInputWrap({
          inputHtml: `
          <input
            type="text"
            id="${id}-min"
            name="prixMin"
            class="form-input form-input--price"
            inputmode="decimal"
            autocomplete="off"
            aria-label="Prix minimum"${minPh}
          >`,
        })}
        <span class="form-price-range-sep" aria-hidden="true">–</span>
        ${renderPriceFieldInputWrap({
          inputHtml: `
          <input
            type="text"
            id="${id}-max"
            name="prixMax"
            class="form-input form-input--price"
            inputmode="decimal"
            autocomplete="off"
            aria-label="Prix maximum (optionnel)"${maxPh}
          >`,
        })}
      </div>
    </div>
  `;
}

export function populatePriceRangeFields(form, item) {
  const { prixMin, prixMax } = normalizeItemPrice(item);
  const minEl = form.elements.prixMin;
  const maxEl = form.elements.prixMax;

  if (minEl) minEl.value = prixMin != null ? formatPrettyMoneyAmount(prixMin) : '';
  if (maxEl) maxEl.value = prixMax != null ? formatPrettyMoneyAmount(prixMax) : '';
}

function hasInvalidMoneyInput(value) {
  if (value == null || String(value).trim() === '') return false;
  return parseMoneyInput(value) == null;
}

export function validatePriceRangeFields(form) {
  const minRaw = form.elements.prixMin?.value;
  const maxRaw = form.elements.prixMax?.value;
  const prixMin = parseMoneyInput(minRaw);
  const prixMax = parseMoneyInput(maxRaw);

  if (hasInvalidMoneyInput(minRaw) || hasInvalidMoneyInput(maxRaw)) {
    return 'Saisissez un montant valide (ex. 25 ou 25,50).';
  }

  if (prixMax != null && prixMin == null) {
    return 'Indiquez un prix minimum si vous renseignez un maximum.';
  }

  if (prixMin != null && prixMax != null && prixMin > prixMax) {
    return 'Le prix minimum doit être inférieur ou égal au maximum.';
  }

  return null;
}

export function collectPriceRangeData(form, { isEdit = false } = {}) {
  let prixMin = parseMoneyInput(form.elements.prixMin?.value);
  let prixMax = parseMoneyInput(form.elements.prixMax?.value);

  if (prixMin == null && prixMax == null) {
    if (!isEdit) return {};
    return {
      prixMin: deleteField(),
      prixMax: deleteField(),
      prix: deleteField(),
    };
  }

  if (prixMax != null && prixMax === prixMin) {
    prixMax = null;
  }

  if (!isEdit) {
    const data = { prixMin };
    if (prixMax != null) data.prixMax = prixMax;
    return data;
  }

  return {
    prix: deleteField(),
    prixMin,
    prixMax: prixMax != null ? prixMax : deleteField(),
  };
}
