import { Shop, User } from "../types";
import { indiaMoment, indiaToday, listDays } from "./date";

/** Normalize `user.myShopId` whether it is a string or populated `{ _id }`. */
export function getMyShopId(
  user: Pick<User, "myShopId"> | null | undefined,
): string | null {
  const raw = user?.myShopId;
  if (!raw) return null;
  if (typeof raw === "object") {
    return raw._id ? String(raw._id) : null;
  }
  return String(raw);
}

/** Admin route param takes precedence; otherwise owner's shop id. */
export function getTargetShopId(
  user: Pick<User, "myShopId"> | null | undefined,
  paramShopId?: string | string[] | null,
): string | null {
  if (paramShopId != null && paramShopId !== "") {
    return Array.isArray(paramShopId) ? paramShopId[0] || null : paramShopId;
  }
  return getMyShopId(user);
}

/**
 * Salons want some notice, and the clock moves on while a screen is open. The
 * server already leaves out what is too soon, so only today needs a look.
 */
export const isTimeStillOpen = (
  shop: Pick<Shop, "minBookingNotice">,
  date: string,
  time: string,
  now: number,
): boolean => {
  if (date !== indiaToday(now)) return true;
  return indiaMoment(date, time) > now + (shop.minBookingNotice || 0) * 60000;
};

const MAX_DAYS_AHEAD = 30;

/** Today and the days after it, as far ahead as the salon takes bookings. */
export const listBookingDays = (
  shop: Pick<Shop, "maxBookingNotice"> | null | undefined,
  now: number,
): string[] =>
  listDays(
    indiaToday(now),
    Math.min(shop?.maxBookingNotice || MAX_DAYS_AHEAD, MAX_DAYS_AHEAD) + 1,
  );
