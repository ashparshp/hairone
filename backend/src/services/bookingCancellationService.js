const {
  creditBookingCancellation,
  creditBookingNoShow,
} = require("./walletService");
const {
  isCancellableStatus,
} = require("../utils/bookingStatusUtils");

const cancelBookingRecord = async (
  booking,
  { session = null, reasonNote = null } = {},
) => {
  if (booking.status === "cancelled") {
    return {
      booking,
      walletCreditIssued: booking.cancelWalletCreditAmount || 0,
      alreadyCancelled: true,
    };
  }

  if (!isCancellableStatus(booking.status)) {
    const error = new Error(
      booking.status === "checked-in"
        ? "Checked-in bookings cannot be cancelled. Mark completed or no-show."
        : "This booking cannot be cancelled.",
    );
    error.status = 400;
    throw error;
  }

  const walletCreditIssued = await creditBookingCancellation(booking, session);

  booking.status = "cancelled";
  booking.activeBooking = false;
  if (reasonNote) {
    booking.notes = booking.notes
      ? `${booking.notes}\n${reasonNote}`
      : reasonNote;
  }
  await booking.save({ session });

  return { booking, walletCreditIssued, alreadyCancelled: false };
};

/**
 * Mark no-show and credit prepaid amount (same wallet path as cancel,
 * ignoring the late-cancel window). Call while status is still active.
 */
const markBookingNoShow = async (
  booking,
  { session = null, reasonNote = null } = {},
) => {
  if (booking.status === "no-show" || booking.status === "missed") {
    return {
      booking,
      walletCreditIssued: booking.cancelWalletCreditAmount || 0,
      alreadyNoShow: true,
    };
  }

  if (!["upcoming", "pending", "checked-in"].includes(booking.status)) {
    const error = new Error("This booking cannot be marked as no-show.");
    error.status = 400;
    throw error;
  }

  const walletCreditIssued = await creditBookingNoShow(booking, session);

  booking.status = "no-show";
  booking.activeBooking = false;
  if (reasonNote) {
    booking.notes = booking.notes
      ? `${booking.notes}\n${reasonNote}`
      : reasonNote;
  }
  await booking.save({ session });

  return { booking, walletCreditIssued, alreadyNoShow: false };
};

module.exports = {
  cancelBookingRecord,
  markBookingNoShow,
};
