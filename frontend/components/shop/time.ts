/** While typing: only digits, the last two are the minutes. "1030" shows 10:30. */
export const typeTime = (text: string) => {
  const digits = text.replace(/\D/g, "").slice(0, 4);
  return digits.length < 3
    ? digits
    : `${digits.slice(0, -2)}:${digits.slice(-2)}`;
};

/** "9", "930" and "9:30" as "09:00" and "09:30". Empty stays empty, null is not a time. */
export const readTime = (text: string): string | null => {
  const digits = text.replace(/\D/g, "");
  if (!digits) return "";
  const hour = digits.length < 3 ? digits : digits.slice(0, -2);
  const minute = digits.length < 3 ? "00" : digits.slice(-2);
  if (Number(hour) > 23 || Number(minute) > 59) return null;
  return `${hour.padStart(2, "0")}:${minute}`;
};

export const TIME_HELP = "Enter times like 10:00 or 18:30.";
