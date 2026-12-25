/** 124500 becomes 1,24,500. */
export const groupDigits = (whole: string) => {
  const head = whole.slice(0, -3);
  return head
    ? `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`
    : whole;
};

/** ₹1,24,500, or ₹360.50 when there are paise. */
export const formatMoney = (amount?: number | null) => {
  const value = Math.round((Number(amount) || 0) * 100) / 100;
  const [whole, paise] = Math.abs(value)
    .toFixed(Number.isInteger(value) ? 0 : 2)
    .split(".");
  return `${value < 0 ? "-" : ""}₹${groupDigits(whole)}${paise ? `.${paise}` : ""}`;
};
