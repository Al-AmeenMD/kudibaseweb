const DEFAULT_CURRENCY = "NGN";
const STORAGE_KEY = "kudibase_currency";

export function getCurrency() {
  return localStorage.getItem(STORAGE_KEY) || DEFAULT_CURRENCY;
}

export function setCurrency(nextCurrency) {
  localStorage.setItem(STORAGE_KEY, nextCurrency || DEFAULT_CURRENCY);
}

export function formatMoney(value) {
  const currency = getCurrency();
  if (Number.isNaN(Number(value))) return "-";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(Number(value));
}
