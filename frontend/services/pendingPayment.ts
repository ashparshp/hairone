import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const PENDING_PAYMENT_KEY = "hairone_pending_payment_v1";

export type PendingPayment = {
  paymentOrderId: string;
  razorpayOrderId: string;
  shopId: string;
  createdAt: number;
  /** Present only if checkout returned ids before a crash mid-verify */
  razorpayPaymentId?: string;
  razorpaySignature?: string;
};

async function readRaw(): Promise<string | null> {
  if (Platform.OS === "web") {
    return localStorage.getItem(PENDING_PAYMENT_KEY);
  }
  return SecureStore.getItemAsync(PENDING_PAYMENT_KEY);
}

async function writeRaw(value: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(PENDING_PAYMENT_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(PENDING_PAYMENT_KEY, value);
}

async function deleteRaw(): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.removeItem(PENDING_PAYMENT_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(PENDING_PAYMENT_KEY);
}

export async function savePendingPayment(
  pending: PendingPayment,
): Promise<void> {
  await writeRaw(JSON.stringify(pending));
}

export async function clearPendingPayment(): Promise<void> {
  await deleteRaw();
}

export async function getPendingPayment(): Promise<PendingPayment | null> {
  try {
    const raw = await readRaw();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingPayment;
    if (
      !parsed?.paymentOrderId ||
      !parsed?.razorpayOrderId ||
      !parsed?.shopId
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
