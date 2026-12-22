import { Linking, Platform } from "react-native";
import {
  BookingLike,
  formatServices,
  getShop,
} from "./bookingDisplay";

export const openDirections = async (booking: BookingLike) => {
  const shop = getShop(booking);
  const { lat, lng } = shop.coordinates || {};
  const hasPoint = lat != null && lng != null;
  const place = [shop.name, shop.address].filter(Boolean).join(", ");
  if (!hasPoint && !place) throw new Error("No location");

  const label = encodeURIComponent(shop.name || "Salon");
  const url = hasPoint
    ? Platform.select({
        ios: `maps:0,0?q=${label}@${lat},${lng}`,
        android: `geo:0,0?q=${lat},${lng}(${label})`,
        default: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      })
    : Platform.select({
        ios: `maps:0,0?q=${encodeURIComponent(place)}`,
        android: `geo:0,0?q=${encodeURIComponent(place)}`,
        default: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`,
      });
  await Linking.openURL(url);
};

const calendarStamp = (date: string, time: string) =>
  `${date.replace(/-/g, "")}T${time.replace(":", "").padStart(4, "0")}00`;

/**
 * Opens a pre-filled Google Calendar event. A link needs no native module,
 * so it also works on builds that are already installed. Salon times are IST.
 */
export const addToCalendar = async (booking: BookingLike) => {
  const { date, startTime, endTime } = booking;
  if (!date || !startTime) throw new Error("No date");

  const shop = getShop(booking);
  const query = [
    ["action", "TEMPLATE"],
    ["text", shop.name || "Salon visit"],
    [
      "dates",
      `${calendarStamp(date, startTime)}/${calendarStamp(date, endTime || startTime)}`,
    ],
    ["ctz", "Asia/Kolkata"],
    ["details", formatServices(booking)],
    ["location", shop.address || ""],
  ]
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  await Linking.openURL(`https://calendar.google.com/calendar/render?${query}`);
};
