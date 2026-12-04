/** Utilitaires partagés (sans dépendance, sans effet de bord à l'import). */

export const BEVERAGES = Object.freeze({
  espresso: Object.freeze({ label: 'Espresso', maxLevel: 0.6 }),
  long: Object.freeze({ label: 'Café long', maxLevel: 0.88 }),
  cappuccino: Object.freeze({ label: 'Cappuccino', maxLevel: 0.9 }),
});

export const THEMES = Object.freeze(['dark', 'light']);

export const DEFAULT_MESSAGES = Object.freeze([
  'Votre café se prépare...',
  'Les grains sont en pleine réunion.',
  'Le barista travaille pour vous.',
  'Encore quelques gouttes de patience.',
  'Votre expérience sera bientôt prête.',
]);

export const DEFAULT_LABELS = Object.freeze({
  close: 'Fermer',
  done: 'Votre café est prêt !',
  doneButton: 'Fermer',
  ready: 'Il n’y a plus qu’à savourer.',
  waiting: 'Durée inconnue, merci de patienter.',
  progress: 'Préparation en cours',
});

export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let counter = 0;
export const uid = () => `litha-${++counter}`;

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/**
 * Valide une progression. Refuse tout ce qui n'est pas un nombre fini entre 0 et 100.
 * @returns {number}
 */
export function assertProgress(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new TypeError(`LithaLoader: la progression doit être un nombre entre 0 et 100 (reçu : ${describe(value)}).`);
  }
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`LithaLoader: la progression doit être comprise entre 0 et 100 (reçu : ${value}).`);
  }
  return value;
}

function describe(v) {
  return typeof v === 'number' ? 'NaN' : `${typeof v} ${JSON.stringify(v)}`;
}

export function formatPercent(n) {
  return `${Math.round(n)}\u00a0%`;
}

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** N'accepte que des valeurs de couleur CSS « raisonnables ». */
export function isSafeColor(value) {
  return typeof value === 'string' && value.length <= 64 && /^[#()%.,\s\/a-zA-Z0-9-]+$/.test(value);
}

/** Texte lisible (sombre ou clair) sur un fond hexadécimal ; sombre par défaut. */
export function readableTextOn(color) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color).trim());
  if (!m) return '#1a0f05';
  let hex = m[1];
  if (hex.length === 3) hex = hex.replace(/./g, (c) => c + c);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.38 ? '#1a0f05' : '#ffffff';
}
