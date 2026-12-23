import api from "./api";
import { PendingPayment } from "./pendingPayment";
import { getBookingId } from "../utils/ticket";
import {
  BookingPaymentOrderResponse,
  GetPaymentOrderResponse,
  RazorpayCheckoutResult,
  VerifyBookingPaymentResponse,
} from "../types/payment";

export interface BookingPaymentDraft {
  shopId: string;
  barberId: string;
  serviceNames: string[];
  totalPrice: number;
  totalDuration: number;
  date: string;
  startTime: string;
  bookingMode: string;
  applyWalletCredit?: boolean;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const createBookingPaymentOrder = async (
  draft: BookingPaymentDraft,
): Promise<BookingPaymentOrderResponse> => {
  const response = await api.post<BookingPaymentOrderResponse>(
    "/payments/create-booking-order",
    draft,
  );
  return response.data;
};

export const getPaymentOrder = async (
  paymentOrderId: string,
): Promise<GetPaymentOrderResponse> => {
  const response = await api.get<GetPaymentOrderResponse>(
    `/payments/orders/${paymentOrderId}`,
  );
  return response.data;
};

export const verifyBookingPayment = async (input: {
  paymentOrderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<VerifyBookingPaymentResponse> => {
  const response = await api.post<VerifyBookingPaymentResponse>(
    "/payments/verify-booking",
    input,
  );
  return response.data;
};

export type PaymentOutcome =
  | { state: "booked"; bookingId: string | null }
  | { state: "returned"; message: string } // as account credit or a refund
  | { state: "unpaid"; final: boolean }
  | { state: "unknown" };

const isReturned = (reason?: string | null): reason is string =>
  /credited|refunded/.test(reason || "");

const returned = (reason: string): PaymentOutcome => ({
  state: "returned",
  message: reason.replace(
    /^booking_failed:\s*/,
    "This time is no longer available. ",
  ),
});

const checkOnce = async (pending: PendingPayment): Promise<PaymentOutcome> => {
  const { paymentOrderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = pending;
  const hasProof = Boolean(razorpayPaymentId && razorpaySignature);

  if (razorpayPaymentId && razorpaySignature) {
    try {
      const res = await verifyBookingPayment({
        paymentOrderId,
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });
      return {
        state: "booked",
        bookingId:
          getBookingId(res.booking) ||
          res.bookingId ||
          res.paymentOrder?.bookingId ||
          null,
      };
    } catch (error: any) {
      const message = error?.response?.data?.message || "";
      if (isReturned(message)) return returned(message);
      if (!error?.response) return { state: "unknown" };
      // The order itself may still know how the payment ended.
    }
  }

  try {
    const { paymentOrder } = await getPaymentOrder(paymentOrderId);
    if (paymentOrder.status === "paid") {
      return { state: "booked", bookingId: paymentOrder.bookingId };
    }
    if (paymentOrder.status === "failed" && isReturned(paymentOrder.failureReason)) {
      return returned(paymentOrder.failureReason);
    }
    if (hasProof || paymentOrder.status === "processing") {
      return { state: "unknown" };
    }
    return { state: "unpaid", final: paymentOrder.status !== "created" };
  } catch (error: any) {
    return error?.response?.status === 404
      ? { state: "unpaid", final: true }
      : { state: "unknown" };
  }
};

/**
 * Finds out how a payment ended. "unknown" means the person may have paid, so
 * they must not be asked to pay again.
 */
export const checkPayment = async (
  pending: PendingPayment,
  { maxAttempts = 1 } = {},
): Promise<PaymentOutcome> => {
  const giveUpAt = Date.now() + 20000;
  let outcome = await checkOnce(pending);
  for (
    let attempt = 1;
    attempt < maxAttempts && outcome.state === "unknown" && Date.now() < giveUpAt;
    attempt += 1
  ) {
    await sleep(1500 * attempt);
    outcome = await checkOnce(pending);
  }
  return outcome;
};

export type { RazorpayCheckoutResult };
