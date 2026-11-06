/**
 * Arabic-Indic (U+0660–0669) and Extended Arabic-Indic (U+06F0–06F9) digits as 0-9, so a number
 * typed on an Arabic keyboard reads the same as one typed in Western digits.
 */
export function toWesternDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/** Only the digits of a value, after converting Arabic-Indic digits (drops spaces, dashes, letters). */
export function digitsOnly(value: string): string {
  return toWesternDigits(value).replace(/\D/g, '');
}
