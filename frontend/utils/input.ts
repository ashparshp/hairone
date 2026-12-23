/** A typed price: "1,200" is 1200 and "149.50" keeps its paise. NaN if it is not a price. */
export const parsePrice = (text: string): number => {
  const plain = text.replace(/[₹\s]/g, "");
  return /^(\d+|\d{1,3}(,\d{2,3})*,\d{3})(\.\d{1,2})?$/.test(plain)
    ? Number(plain.replace(/,/g, ""))
    : NaN;
};

/** A typed whole number, NaN for anything else. */
export const parseWhole = (text: string): number =>
  /^\d+$/.test(text.trim()) ? Number(text) : NaN;

export const DEFAULT_RULES = {
  bufferTime: 0,
  minBookingNotice: 60,
  maxBookingNotice: 30,
};

/** Booking rules as typed. An empty field means the value shown as its hint. */
export const readBookingRules = (
  buffer: string,
  minNotice: string,
  maxNotice: string,
): typeof DEFAULT_RULES | null => {
  const read = (text: string, hint: number) =>
    text.trim() ? parseWhole(text) : hint;
  const rules = {
    bufferTime: read(buffer, DEFAULT_RULES.bufferTime),
    minBookingNotice: read(minNotice, DEFAULT_RULES.minBookingNotice),
    maxBookingNotice: read(maxNotice, DEFAULT_RULES.maxBookingNotice),
  };
  return Object.values(rules).some(Number.isNaN) ? null : rules;
};
