import { formatLocalDate } from "./date";
import { formatMoney } from "./money";

/** Bookings as the API returns them: refs may be populated or plain ids. */
export type BookingLike = {
  _id?: string;
  id?: string;
  bookingKey?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  status?: string;
  serviceNames?: string[];
  finalPrice?: number;
  totalPrice?: number;
  walletCreditApplied?: number;
  amountDue?: number;
  paymentMethod?: string;
  razorpayPaymentId?: string;
  paymentOrderId?: string;
  isRated?: boolean;
  shopId?: any;
  barberId?: any;
};

export type BookingShop = {
  _id?: string;
  name?: string;
  address?: string;
  image?: string;
  rating?: number;
  reviewCount?: number;
  coordinates?: { lat?: number; lng?: number };
  ownerId?: { phone?: string } | string;
};

const ACTIVE_STATUSES = ["upcoming", "pending", "checked-in"];

export const isActiveBooking = (booking: BookingLike) =>
  ACTIVE_STATUSES.includes(booking.status || "");

export const getShop = (booking?: BookingLike | null): BookingShop =>
  booking?.shopId && typeof booking.shopId === "object" ? booking.shopId : {};

export const getShopPhone = (booking?: BookingLike | null) => {
  const owner = getShop(booking).ownerId;
  return owner && typeof owner === "object" ? owner.phone : undefined;
};

export const getBarberName = (booking?: BookingLike | null): string =>
  (typeof booking?.barberId === "object" && booking?.barberId?.name) || "";

const parseDay = (date?: string) => {
  const [y, m, d] = (date || "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};

/** "Wed 23 Dec" */
export const formatBookingDay = (date?: string) => {
  const day = parseDay(date);
  if (!day) return date || "";
  const weekday = day.toLocaleDateString("en-GB", { weekday: "short" });
  const month = day.toLocaleDateString("en-GB", { month: "short" });
  return `${weekday} ${day.getDate()} ${month}`;
};

/** "Today", "Tomorrow", "In 3 days", or the date once it is further out or past. */
export const formatRelativeDay = (date?: string, now = new Date()) => {
  const day = parseDay(date);
  if (!day) return date || "";
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  return formatBookingDay(date);
};

export const isBookingToday = (booking: BookingLike) =>
  booking.date === formatLocalDate(new Date());

const sortKey = (booking: BookingLike) =>
  `${booking.date || ""}T${booking.startTime || ""}`;

export const byStartTime = (a: BookingLike, b: BookingLike) =>
  sortKey(a).localeCompare(sortKey(b));

/** Combos are stored as "Name (item, item)"; lists only need the name. */
export const formatServices = (booking: BookingLike) =>
  (booking.serviceNames || [])
    .map((name) => name.split(" (")[0])
    .join(", ");

export const getPrice = (booking: BookingLike) =>
  booking.finalPrice ?? booking.totalPrice ?? 0;

export const getAmountDue = (booking: BookingLike) =>
  booking.amountDue ??
  Math.max(0, getPrice(booking) - (booking.walletCreditApplied || 0));

export const formatPayment = (booking: BookingLike) => {
  const due = getAmountDue(booking);
  if (due <= 0) {
    return (booking.walletCreditApplied || 0) > 0
      ? "Paid with account credit"
      : "Nothing to pay";
  }
  const paidOnline =
    (booking.paymentMethod || "").toUpperCase() === "ONLINE" ||
    Boolean(booking.razorpayPaymentId);
  return paidOnline
    ? `${formatMoney(due)} paid online`
    : `Pay ${formatMoney(due)} at the salon`;
};

export const formatPastStatus = (booking: BookingLike) => {
  if (booking.status === "cancelled") return "cancelled";
  if (booking.status === "no-show" || booking.status === "missed") {
    return "missed";
  }
  return formatMoney(getPrice(booking));
};
