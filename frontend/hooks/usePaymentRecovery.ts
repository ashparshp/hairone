import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useBooking } from "../context/BookingContext";
import { useToast } from "../context/ToastContext";
import { checkPayment } from "../services/payments";
import {
  clearPendingPayment,
  getPendingPayment,
  isCheckoutOpen,
} from "../services/pendingPayment";

/**
 * Finishes a payment that was interrupted, for example when the app was closed
 * while the person was in their UPI app. Runs at start, after a login and when
 * the app comes back to the front.
 */
export const usePaymentRecovery = () => {
  const { user, refreshUser } = useAuth();
  const { fetchBookings } = useBooking();
  const { showToast } = useToast();
  const router = useRouter();
  const userId = user?._id;
  const running = useRef(false);

  const recover = async (id: string, isCurrent: () => boolean) => {
    if (running.current || isCheckoutOpen()) return;
    running.current = true;
    try {
      const pending = await getPendingPayment(id);
      if (!pending) return;
      const outcome = await checkPayment(pending, { maxAttempts: 3 });
      if (!isCurrent() || isCheckoutOpen()) return;

      if (outcome.state === "unknown") {
        if (pending.razorpayPaymentId) {
          showToast(
            "We are confirming your last payment. Please do not pay again.",
            "info",
          );
        }
        return;
      }
      if (outcome.state === "unpaid") {
        if (outcome.final) await clearPendingPayment(id, pending.paymentOrderId);
        return;
      }

      await clearPendingPayment(id, pending.paymentOrderId);
      await refreshUser();
      fetchBookings();
      if (outcome.state === "returned") {
        showToast(outcome.message, "info");
        return;
      }
      showToast("Your payment went through", "success");
      if (outcome.bookingId) {
        router.push({
          pathname: "/salon/success",
          params: { bookingId: outcome.bookingId },
        } as any);
      }
    } finally {
      running.current = false;
    }
  };

  const latest = useRef(recover);
  useEffect(() => {
    latest.current = recover;
  });

  useEffect(() => {
    if (!userId) return;
    let current = true;
    const run = () => latest.current(userId, () => current);
    run();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => {
      current = false;
      sub.remove();
    };
  }, [userId]);
};
