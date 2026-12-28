/** Canonical Indian mobile: 10 digits starting with 6–9. */
export const normalizeIndianPhone = (input: string): string | null => {
  const digits = String(input || "").replace(/\D/g, "");
  if (!digits) return null;

  let candidate = digits;
  if (candidate.length === 12 && candidate.startsWith("91")) {
    candidate = candidate.slice(2);
  } else if (candidate.length === 11 && candidate.startsWith("0")) {
    candidate = candidate.slice(1);
  }

  if (candidate.length !== 10) return null;
  if (!/^[6-9]\d{9}$/.test(candidate)) return null;
  return candidate;
};

/** "+91 98123 45670", or the number as it is when it is not an Indian one. */
export const formatPhone = (input?: string | null): string => {
  const phone = normalizeIndianPhone(input || "");
  return phone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : input || "";
};

/** What stays of a typed or pasted number next to the +91 on the screen. */
export function typedPhone(text: string): string {
  let digits = text.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length >= 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  // Extra digits stay visible: cutting them could reach a stranger.
  return digits.slice(0, 12);
}

export function phoneProblem(phone: string): string | undefined {
  if (phone.length > 10) return "This number is too long. Use 10 digits.";
  if (phone.length === 10 && !normalizeIndianPhone(phone)) {
    return "Check this number. It should start with 6, 7, 8 or 9.";
  }
  return undefined;
}
