import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/** One record per person, because people share phones. */
const keyFor = (userId: string) => `hairone_pending_payment_v1_${userId}`;

/** By then the server has settled the payment, whatever happened here. */
const KEEP_MS = 24 * 60 * 60 * 1000;

export type PendingPayment = {
  paymentOrderId: string;
  razorpayOrderId: string;
  shopId: string;
  createdAt: number;
  /** Present only if checkout returned ids before a crash mid-verify */
  razorpayPaymentId?: string;
  razorpaySignature?: string;
};

async function readRaw(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function writeRaw(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteRaw(key: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function savePendingPayment(
  userId: string,
  pending: PendingPayment,
): Promise<void> {
  await writeRaw(keyFor(userId), JSON.stringify(pending));
}

export async function getPendingPayment(
  userId: string,
): Promise<PendingPayment | null> {
  try {
    const raw = await readRaw(keyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingPayment;
    if (
      !parsed?.paymentOrderId ||
      !parsed?.razorpayOrderId ||
      !parsed?.shopId ||
      !(Date.now() - parsed.createdAt < KEEP_MS)
    ) {
      await deleteRaw(keyFor(userId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Forgets this order only; a newer payment may have been saved since. */
export async function clearPendingPayment(
  userId: string,
  paymentOrderId: string,
): Promise<void> {
  const saved = await getPendingPayment(userId);
  if (saved?.paymentOrderId === paymentOrderId) await deleteRaw(keyFor(userId));
}

let checkoutOpen = false;

/** While the booking screen is paying, nobody else should settle the payment. */
export const setCheckoutOpen = (open: boolean) => {
  checkoutOpen = open;
};

export const isCheckoutOpen = () => checkoutOpen;
