import {
  formatDate,
  isSettlementOpen,
  type Settlement,
} from "../../utils/adminDisplay";
import { parseDay } from "../../utils/date";
import type { Tone } from "../ui/Kit";

/** A PAYOUT goes from HairOne to the shop, a COLLECTION the other way. */
export const isPayout = (payment: Settlement) => payment.type === "PAYOUT";

export const canSendReference = (payment: Settlement) =>
  !isPayout(payment) &&
  (payment.status.includes("PENDING") || payment.status === "GENERATED");

export const getPaymentStatus = (
  payment: Settlement,
): { label: string; tone: Tone } => {
  if (payment.status === "COMPLETED") {
    return {
      label: payment.amount > 0 ? "Paid" : "Nothing to pay",
      tone: "success",
    };
  }
  if (payment.status === "FAILED") return { label: "Failed", tone: "danger" };
  if (payment.status === "PAYMENT_SUBMITTED") {
    return { label: "Being checked", tone: "muted" };
  }
  if (isPayout(payment)) return { label: "Not paid yet", tone: "muted" };
  return { label: "To pay", tone: "warning" };
};

/** "16 Dec to 22 Dec", or when it was made on a server without the dates. */
export const formatPeriod = (payment: Settlement): string => {
  const start = formatDate(parseDay(payment.dateRange?.start));
  const end = formatDate(parseDay(payment.dateRange?.end));
  if (!start || !end) return formatDate(payment.createdAt);
  return start === end ? start : `${start} to ${end}`;
};

export const sumOpen = (payments: Settlement[], type: Settlement["type"]) =>
  payments
    .filter((payment) => payment.type === type && isSettlementOpen(payment))
    .reduce((sum, payment) => sum + (payment.amount || 0), 0);
