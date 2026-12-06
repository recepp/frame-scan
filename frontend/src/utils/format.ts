const formatters = new Map<number, Intl.NumberFormat>();

/** Formats a number the Turkish way (10.709,5 → "10.709,50"), with a fixed number of decimals. */
export const fmtNumber = (value: number, digits = 2): string => {
  let f = formatters.get(digits);
  if (!f) {
    f = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    formatters.set(digits, f);
  }
  return f.format(Number.isFinite(value) ? value : 0);
};

/** Area in m², Turkish decimal comma: 10.709 → "10,71". Use digits=3 for cutting lists. */
export const fmtM2 = (value: number, digits = 2): string => fmtNumber(value, digits);
