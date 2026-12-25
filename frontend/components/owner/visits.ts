import { formatRupees } from "../../utils/adminDisplay";
import {
  formatBookingDay,
  formatServices,
  getAmountDue,
  getPrice,
  isActiveBooking,
  type BookingLike,
} from "../../utils/bookingDisplay";
import { getIndiaDay, indiaMoment, indiaToday } from "../../utils/date";
import type { Tone } from "../ui/Kit";

/** A booking as the salon sees it: a visit, a walk-in or blocked time. */
export type Visit = BookingLike & {
  _id: string;
  type?: string;
  notes?: string;
  userId?: { name?: string; phone?: string } | null;
};

export const isBlock = (visit: Visit) => visit.type === "blocked";
export const isWalkIn = (visit: Visit) => visit.type === "walk-in";

/** On the day itself also before the time: customers come early. */
export const canCheckIn = (visit: Visit, now: number): boolean =>
  visit.status === "upcoming" && (visit.date || "") <= indiaToday(now);

/** The server refuses a no-show before the visit was due to start. */
export const canBeNoShow = (visit: Visit, now: number): boolean =>
  indiaMoment(visit.date || "", visit.startTime || "") <= now;

/** Walk-ins have no account, so their name is what the salon typed. */
export const getVisitName = (visit: Visit): string => {
  if (isBlock(visit)) return "Blocked time";
  if (visit.userId?.name) return visit.userId.name;
  return (isWalkIn(visit) && visit.notes) || "Guest";
};

export const getVisitNote = (visit: Visit): string =>
  isWalkIn(visit) && !visit.userId?.name ? "" : visit.notes || "";

/** Empty for walk-ins and blocks: the server only stores a filler there. */
export const getVisitServices = (visit: Visit): string =>
  isBlock(visit) || isWalkIn(visit) ? "" : formatServices(visit);

/** "Today", "Tomorrow" or "Sat 26 Dec" */
export const formatVisitDay = (date?: string): string => {
  if (date === getIndiaDay()) return "Today";
  if (date === getIndiaDay(1)) return "Tomorrow";
  return formatBookingDay(date);
};

export const formatVisitTime = (visit: Visit): string =>
  visit.endTime ? `${visit.startTime} – ${visit.endTime}` : visit.startTime || "";

export const getVisitStatus = (
  visit: Visit,
): { label: string; tone: Tone } => {
  switch (visit.status) {
    case "cancelled":
      return { label: "Cancelled", tone: "muted" };
    case "no-show":
      return { label: "No-show", tone: "muted" };
    case "completed":
      return { label: "Completed", tone: "success" };
    case "checked-in":
      return { label: "Checked in", tone: "success" };
    case "pending":
      return { label: "New request", tone: "warning" };
  }
  if (isBlock(visit)) return { label: "Blocked", tone: "muted" };
  if (isWalkIn(visit)) return { label: "Walk-in", tone: "muted" };
  if (visit.status === "upcoming") return { label: "Confirmed", tone: "muted" };
  return { label: visit.status || "", tone: "muted" };
};

const isPaidOnline = (visit: Visit) =>
  (visit.paymentMethod || "").toUpperCase() === "ONLINE" ||
  Boolean(visit.razorpayPaymentId);

/** What the salon still has to take from the customer. */
export const getToCollect = (visit: Visit): number =>
  isActiveBooking(visit) && !isPaidOnline(visit)
    ? Math.max(0, getAmountDue(visit))
    : 0;

/** "Collect ₹900", "Paid online", or only the price once the visit is over. */
export const getVisitMoney = (visit: Visit): { text: string; paid: boolean } | null => {
  if (!(getPrice(visit) > 0)) return null;
  if (!isActiveBooking(visit)) {
    return { text: formatRupees(getPrice(visit)), paid: false };
  }
  if (!(getAmountDue(visit) > 0)) return { text: "Paid with credit", paid: true };
  if (isPaidOnline(visit)) return { text: "Paid online", paid: true };
  return { text: `Collect ${formatRupees(getToCollect(visit))}`, paid: false };
};
