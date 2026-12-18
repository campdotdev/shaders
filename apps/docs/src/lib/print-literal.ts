const DECIMAL_PLACES = 4;

export const roundNumber = (value: number) =>
  Math.round(value * 10 ** DECIMAL_PLACES) / 10 ** DECIMAL_PLACES;

export function printString(value: string): string {
  const singles = value.split("'").length - 1;
  const doubles = value.split('"').length - 1;
  const quote = singles > doubles ? '"' : "'";
  const escaped = value
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll(' ', '\\u2028')
    .replaceAll(' ', '\\u2029')
    .replaceAll(quote, `\\${quote}`);

  return `${quote}${escaped}${quote}`;
}
