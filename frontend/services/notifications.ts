import { Platform } from "react-native";
import Constants from "expo-constants";
import type { DevicePushToken, NotificationResponse } from "expo-notifications";
import api, { getApiAuthToken } from "./api";
import { readFlag, writeFlag } from "../utils/phoneFlags";

type PushPackage = typeof import("expo-notifications");

/** "ask": this phone has not put the question yet. */
export type PushPermission = "on" | "ask" | "refused" | "unavailable";

/** The data that the server sends along with a message. */
export type PushMessage = {
  kind?: string;
  bookingId?: string;
  shopId?: string;
};

const ASKED_KEY = "hairone_push_asked_v1";
const LAST_TAP_KEY = "hairone_push_last_tap_v1";

const CUSTOMER_KINDS = [
  "booking-confirmed",
  "booking-moved",
  "booking-cancelled",
  "visit-reminder",
];
const OWNER_KINDS = [
  "new-booking",
  "new-request",
  "visit-moved",
  "visit-cancelled",
];

const nothing = () => {};

let pushPackage: PushPackage | null | undefined;

/** null in a browser: the package only works on a phone. */
function getPackage(): PushPackage | null {
  if (pushPackage !== undefined) return pushPackage;
  pushPackage = null;
  if (Platform.OS === "web") return null;
  try {
    const push: PushPackage = require("expo-notifications");
    // Without this, messages that arrive while the app is open stay invisible.
    push.setNotificationHandler({
      handleNotification: async () => {
        const show = Boolean(getApiAuthToken());
        return {
          shouldShowBanner: show,
          shouldShowList: show,
          shouldPlaySound: show,
          shouldSetBadge: false,
        };
      },
    });
    pushPackage = push;
  } catch (e) {
    if (__DEV__) console.log("Push notifications are not available", e);
  }
  return pushPackage;
}

/** Until they exist, Android shows no message and puts no question. */
async function createChannels(push: PushPackage) {
  if (Platform.OS !== "android") return;
  await push.setNotificationChannelAsync("bookings", {
    name: "Bookings",
    description: "News about bookings and reminders before a visit",
    importance: push.AndroidImportance.HIGH,
  });
  await push.setNotificationChannelAsync("reminders", {
    name: "Haircut reminders",
    description: "When it is time for the next haircut",
    importance: push.AndroidImportance.DEFAULT,
  });
}

let asked = false;

const wasAsked = async () => asked || (await readFlag(ASKED_KEY)) !== null;

export async function getPushPermission(): Promise<PushPermission> {
  const push = getPackage();
  if (!push) return "unavailable";
  try {
    const { status, canAskAgain } = await push.getPermissionsAsync();
    if (status === "granted") return "on";
    if (status === "undetermined") return "ask";
    // Android says "denied" even before the first question.
    const neverAsked =
      Platform.OS === "android" && canAskAgain && !(await wasAsked());
    return neverAsked ? "ask" : "refused";
  } catch {
    return "unavailable";
  }
}

/** Shows the phone's own question. */
export async function askPushPermission(): Promise<PushPermission> {
  const push = getPackage();
  if (!push) return "unavailable";
  try {
    await createChannels(push);
    asked = true;
    await push.requestPermissionsAsync();
    await writeFlag(ASKED_KEY);
  } catch (e) {
    if (__DEV__) console.log("Could not ask for notifications", e);
  }
  return getPushPermission();
}

const idle = { login: "", device: "" };
/** What the server knows already, and what is on its way there. */
let sent = idle;
let sending = idle;

const isSame = (a: typeof idle, b: typeof idle) =>
  a.login === b.login && a.device === b.device;

/**
 * Tells the server that this login gets its messages on this phone. Stays
 * quiet when that fails: without Google services, on a simulator, offline.
 */
export async function registerDevice(
  login: string,
  newToken?: DevicePushToken,
): Promise<void> {
  const push = getPackage();
  if (!push || (!newToken && sent.login === login)) return;
  let current = idle;
  try {
    await createChannels(push);
    const device = newToken ?? (await push.getDevicePushTokenAsync());
    current = { login, device: String(device.data) };
    // Fetching the token also reports it as a new one.
    if (isSame(current, sent) || isSame(current, sending)) return;
    sending = current;
    const { data: token } = await push.getExpoPushTokenAsync({
      projectId: Constants.expoConfig?.extra?.eas?.projectId,
      devicePushToken: device,
    });
    if (getApiAuthToken() !== login) return;
    await api.put(
      "/notifications/device",
      { token, platform: Platform.OS },
      { silent: true },
    );
    sent = current;
  } catch (e) {
    if (__DEV__) console.log("This phone is not registered for messages", e);
  } finally {
    if (sending === current) sending = idle;
  }
}

/** The phone can get a new push token while the app is running. */
export function onNewPushToken(handle: (token: DevicePushToken) => void) {
  const push = getPackage();
  if (!push) return nothing;
  const subscription = push.addPushTokenListener(handle);
  return () => subscription.remove();
}

/** A message arrived while the app is open. */
export function onPushMessage(handle: () => void) {
  const push = getPackage();
  if (!push) return nothing;
  const subscription = push.addNotificationReceivedListener(() => handle());
  return () => subscription.remove();
}

let lastTap = "";

/** A message was tapped, also when that tap started the app. */
export function onPushTap(handle: (message: PushMessage) => void) {
  const push = getPackage();
  if (!push) return nothing;

  const take = async (response: NotificationResponse | null) => {
    const notification = response?.notification;
    const message = notification?.request.content.data as PushMessage | null;
    if (!notification || !message?.kind) return;
    // The tap that started the app is reported twice.
    const tap = `${notification.request.identifier} ${notification.date}`;
    if (tap === lastTap) return;
    lastTap = tap;
    push.clearLastNotificationResponse();
    // Android repeats it when the app is opened again from the recent apps.
    if ((await readFlag(LAST_TAP_KEY)) === tap) return;
    await writeFlag(LAST_TAP_KEY, tap);
    handle(message);
  };

  const subscription = push.addNotificationResponseReceivedListener(take);
  void take(push.getLastNotificationResponse());
  return () => subscription.remove();
}

/** Takes messages for the person who logged out off the screen. */
export function clearShownMessages() {
  getPackage()
    ?.dismissAllNotificationsAsync()
    .catch(nothing);
}

/** Where a tap leads, or null when the message is not for this person. */
export function getTapTarget(
  { kind = "", shopId }: PushMessage,
  role?: string,
): string | null {
  if (role === "user") {
    if (CUSTOMER_KINDS.includes(kind)) return "/(tabs)/bookings";
    if (kind === "haircut-reminder") {
      return shopId ? `/salon/${encodeURIComponent(shopId)}` : "/(tabs)/home";
    }
  }
  // "Upcoming" also has the bookings of the next days, "Today" does not.
  if (role === "owner" && OWNER_KINDS.includes(kind)) {
    return "/salon/shop-schedule?filter=upcoming";
  }
  return null;
}
