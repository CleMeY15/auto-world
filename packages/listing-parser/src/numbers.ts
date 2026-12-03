/**
 * Locale-aware numbers for FR/DE/EN/CH listings. A separator followed by exactly
 * three digits is a thousands separator; a different separator followed by one or
 * two digits is a decimal part. Anything else is not a number we accept.
 */
export const NUMBER_SOURCE = "(?<![\\p{N}.,'])(?:\\d{1,3}(?:[ .,']\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?![\\p{N}])";

const GROUPED = /^(\d{1,3})((?:([ .,'])\d{3})(?:\3\d{3})*)(?:([.,])(\d{1,2}))?$/u;
const PLAIN = /^(\d+)(?:([.,])(\d{1,2}))?$/u;

/** Returns the value in hundredths to stay exact, or undefined when the token is inconsistent. */
export function parseLocaleNumberHundredths(token: string): number | undefined {
  const grouped = GROUPED.exec(token);
  if (grouped) {
    const [, head, groups, separator, decimalSeparator, decimals] = grouped;
    if (decimalSeparator !== undefined && decimalSeparator === separator) return undefined;
    const integer = Number(head! + groups!.replaceAll(separator!, ""));
    const hundredths = integer * 100 + (decimals === undefined ? 0 : Number(decimals.padEnd(2, "0")));
    return Number.isSafeInteger(hundredths) ? hundredths : undefined;
  }
  const plain = PLAIN.exec(token);
  if (!plain) return undefined;
  const [, integerText, , decimals] = plain;
  if (integerText!.length > 12) return undefined;
  const hundredths = Number(integerText) * 100 + (decimals === undefined ? 0 : Number(decimals.padEnd(2, "0")));
  return Number.isSafeInteger(hundredths) ? hundredths : undefined;
}

export function parseLocaleInteger(token: string): number | undefined {
  const hundredths = parseLocaleNumberHundredths(token);
  if (hundredths === undefined || hundredths % 100 !== 0) return undefined;
  return hundredths / 100;
}
