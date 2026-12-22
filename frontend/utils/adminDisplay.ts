import { formatBookingDay } from "./bookingDisplay";
import { formatLocalDate } from "./date";

const groupDigits = (whole: string) => {
  const head = whole.slice(0, -3);
  return head
    ? `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`
    : whole;
};

/** 1,24,500 */
export const formatCount = (value?: number | null) =>
  groupDigits(String(Math.round(Number(value) || 0)));

/** ₹1,24,500, or ₹360.50 when there are paise. */
export const formatRupees = (amount?: number | null) => {
  const value = Math.round((Number(amount) || 0) * 100) / 100;
  const [whole, paise] = Math.abs(value)
    .toFixed(Number.isInteger(value) ? 0 : 2)
    .split(".");
  return `${value < 0 ? "-" : ""}₹${groupDigits(whole)}${paise ? `.${paise}` : ""}`;
};

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

const toDate = (value?: string | number | Date | null) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "22 Dec", with the year once it is not this year. */
export const formatDate = (value?: string | Date | null) => {
  const date = toDate(value);
  if (!date) return "";
  const month = date.toLocaleDateString("en-GB", { month: "short" });
  const year =
    date.getFullYear() === new Date().getFullYear()
      ? ""
      : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${month}${year}`;
};

/** "Just now", "12 min ago", "3 h ago", "Yesterday", "4 days ago", "2 Dec". */
export const formatAgo = (value?: string | Date | null, now = new Date()) => {
  const date = toDate(value);
  if (!date) return "";
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const startOf = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / 86400000);
  if (days === 0) return `${Math.floor(minutes / 60)} h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return formatDate(date);
};

export const formatChatDay = (value?: string | Date | null) => {
  const date = toDate(value);
  if (!date) return "";
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const key = formatLocalDate(date);
  if (key === formatLocalDate(today)) return "Today";
  if (key === formatLocalDate(yesterday)) return "Yesterday";
  return formatBookingDay(key);
};

export const formatClock = (value?: string | Date | null) => {
  const date = toDate(value);
  if (!date) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export type Settlement = {
  _id: string;
  type: "PAYOUT" | "COLLECTION";
  status: string;
  amount: number;
  shopId?: { _id?: string; name?: string; address?: string } | null;
  bookings?: any[];
  dateRange?: { start?: string; end?: string };
  paymentReference?: string;
  paymentSubmittedAt?: string;
  transactionId?: string;
  completedAt?: string;
  createdAt?: string;
};

export const isSettlementOpen = (s: Settlement) =>
  s.status !== "COMPLETED" && s.status !== "FAILED";

export type SettlementStage = "confirm" | "pay" | "wait" | "done" | "failed";

export const getSettlementStage = (s: Settlement): SettlementStage => {
  if (s.status === "COMPLETED") return "done";
  if (s.status === "FAILED") return "failed";
  if (s.type === "PAYOUT") return "pay";
  return s.status === "PAYMENT_SUBMITTED" ? "confirm" : "wait";
};

export const sumAmounts = (items: { amount?: number }[]) =>
  items.reduce((sum, item) => sum + (item.amount || 0), 0);

/** The last message in an open ticket came from the customer or owner. */
export const needsReply = (ticket: any) =>
  ticket?.status !== "closed" &&
  ticket?.messages?.[ticket.messages.length - 1]?.sender === "user";

export const getErrorMessage = (error: any, fallback: string): string =>
  error?.response?.data?.message || fallback;
