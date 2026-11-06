/**
 * Money is stored as integer piasters (100 piasters = 1 EGP), so sums never pick up floating
 * point errors. These helpers convert between piasters and what people type and read.
 *
 * No imports, like the payroll engine: runnable under `node --test` and in the browser alike.
 */

export const PIASTERS_PER_POUND = 100;

/** Arabic-Indic and Extended Arabic-Indic digits as 0-9 (same rule as src/lib/egypt/digits.ts). */
function toWesternDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 464800 → "4,648 ج.م"; 464850 → "4,648.50 ج.م"; -5000 → "-50 ج.م". */
export function formatPiasters(piasters: number): string {
  return `${formatPiastersFigure(piasters)} ج.م`;
}

/** The figure alone, without the currency: 464800 → "4,648". */
export function formatPiastersFigure(piasters: number): string {
  const sign = piasters < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(piasters));
  const pounds = Math.floor(abs / PIASTERS_PER_POUND);
  const rest = abs % PIASTERS_PER_POUND;
  const fraction = rest === 0 ? '' : `.${String(rest).padStart(2, '0')}`;
  return `${sign}${grouped.format(pounds)}${fraction}`;
}

/** Piasters to the editor's text: 5000 → "50"; 5050 → "50.50"; 0 → "". */
export function piastersToInput(piasters: number): string {
  if (piasters === 0) return '';
  return formatPiastersFigure(piasters).replace(/,/g, '');
}

/**
 * "50" → 5000, "50.5" → 5050, "1,250.75" → 125075; Arabic-Indic digits accepted. Returns null for
 * anything that is not a non-negative amount with at most two decimals, or above `maxPiasters`.
 * No floating point: the text is split at the decimal point.
 */
export function parseEgpToPiasters(text: string, maxPiasters = Number.MAX_SAFE_INTEGER): number | null {
  const clean = toWesternDigits(text).trim().replace(/[,\s٬]/g, '').replace('٫', '.');
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const pounds = Number(match[1]);
  const fraction = match[2] ? Number(match[2].padEnd(2, '0')) : 0;
  const piasters = pounds * PIASTERS_PER_POUND + fraction;
  return piasters > maxPiasters ? null : piasters;
}
