/** ₹360, or ₹360.50 when there are paise. */
export const formatMoney = (amount: number) => {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  return `₹${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`;
};
