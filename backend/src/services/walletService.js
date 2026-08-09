const User = require("../models/User");
const Booking = require("../models/Booking");
const WalletTransaction = require("../models/WalletTransaction");
const { buildBookingWindowUTC } = require("../utils/dateUtils");
const { error: logError } = require("../utils/logger");

/** Prepaid cancel credit only when start is at least this far away. */
const LATE_CANCEL_HOURS = 2;

const CREDITABLE_BOOKING_STATUSES = ["upcoming", "pending", "checked-in"];

const roundMoney = (amount) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

const hoursUntilBookingStart = (booking) => {
  if (!booking?.date || !booking?.startTime || !booking?.endTime) return null;
  try {
    const { startAt } = buildBookingWindowUTC(
      booking.date,
      booking.startTime,
      booking.endTime,
    );
    return (startAt.getTime() - Date.now()) / (1000 * 60 * 60);
  } catch (err) {
    logError("hoursUntilBookingStart failed", {
      bookingId: booking._id,
      err,
    });
    return null;
  }
};

const isLateCancelWindow = (booking) => {
  const hoursUntil = hoursUntilBookingStart(booking);
  if (hoursUntil == null) return false;
  return hoursUntil < LATE_CANCEL_HOURS;
};

class WalletServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const getWalletBalance = async (userId, session = null) => {
  let q = User.findById(userId).select("walletBalance");
  if (session) q = q.session(session);
  const user = await q;
  return roundMoney(user?.walletBalance || 0);
};

const creditWallet = async (
  userId,
  amount,
  { reason, referenceType, referenceId, note },
  session = null,
) => {
  const creditAmount = roundMoney(amount);
  if (creditAmount <= 0) {
    throw new WalletServiceError(400, "Credit amount must be positive.");
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $inc: { walletBalance: creditAmount } },
    { returnDocument: 'after', session },
  );

  if (!updated) {
    throw new WalletServiceError(404, "User not found.");
  }

  try {
    await WalletTransaction.create(
      [
        {
          userId,
          type: "credit",
          amount: creditAmount,
          balanceAfter: roundMoney(updated.walletBalance),
          reason,
          referenceType,
          referenceId,
          note,
        },
      ],
      session ? { session } : undefined,
    );
  } catch (err) {
    // Duplicate ledger row — already posted; undo our balance bump.
    if (err?.code === 11000) {
      await User.findByIdAndUpdate(
        userId,
        { $inc: { walletBalance: -creditAmount } },
        { session },
      );
      return getWalletBalance(userId, session);
    }
    throw err;
  }

  return roundMoney(updated.walletBalance);
};

const debitWallet = async (
  userId,
  amount,
  { reason, referenceType, referenceId, note },
  session = null,
) => {
  const debitAmount = roundMoney(amount);
  if (debitAmount <= 0) {
    return getWalletBalance(userId, session);
  }

  const updated = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: debitAmount } },
    { $inc: { walletBalance: -debitAmount } },
    { returnDocument: 'after', session },
  );

  if (!updated) {
    throw new WalletServiceError(400, "Insufficient wallet balance.");
  }

  try {
    await WalletTransaction.create(
      [
        {
          userId,
          type: "debit",
          amount: debitAmount,
          balanceAfter: roundMoney(updated.walletBalance),
          reason,
          referenceType,
          referenceId,
          note,
        },
      ],
      session ? { session } : undefined,
    );
  } catch (err) {
    // Duplicate ledger row — already posted; restore the debit.
    if (err?.code === 11000) {
      await User.findByIdAndUpdate(
        userId,
        { $inc: { walletBalance: debitAmount } },
        { session },
      );
      return getWalletBalance(userId, session);
    }
    throw err;
  }

  return roundMoney(updated.walletBalance);
};

const resolveWalletCredit = async (userId, finalPrice, options = {}) => {
  const { applyWalletCredit = false, walletCreditToUse } = options;
  const balance = await getWalletBalance(userId);

  if (!applyWalletCredit && !(walletCreditToUse > 0)) {
    return {
      walletCreditApplied: 0,
      amountDue: finalPrice,
      walletBalance: balance,
    };
  }

  let walletCreditApplied = 0;
  if (walletCreditToUse > 0) {
    walletCreditApplied = Math.min(
      roundMoney(walletCreditToUse),
      balance,
      finalPrice,
    );
    if (walletCreditApplied < roundMoney(walletCreditToUse)) {
      throw new WalletServiceError(400, "Insufficient wallet balance.");
    }
  } else if (applyWalletCredit) {
    walletCreditApplied = Math.min(balance, finalPrice);
  }

  return {
    walletCreditApplied,
    amountDue: roundMoney(finalPrice - walletCreditApplied),
    walletBalance: balance,
  };
};

/**
 * Prepaid amount to return as wallet credit.
 * Cancel: skipped inside the late window (< 2h before start).
 * No-show: always eligible (unused prepaid visit).
 */
const getCancelCreditAmount = (
  booking,
  { ignoreLateWindow = false } = {},
) => {
  if (booking.cancelWalletCreditedAt) return 0;
  if (!CREDITABLE_BOOKING_STATUSES.includes(booking.status)) return 0;
  if (!ignoreLateWindow && isLateCancelWindow(booking)) return 0;

  const paymentMethod = (booking.paymentMethod || "CASH").toUpperCase();
  const finalPrice = roundMoney(booking.finalPrice ?? booking.totalPrice ?? 0);
  const walletCreditApplied = roundMoney(booking.walletCreditApplied || 0);
  const isOnlinePaid =
    paymentMethod === "ONLINE" ||
    Boolean(booking.razorpayPaymentId || booking.paymentOrderId);

  if (isOnlinePaid && finalPrice > 0) {
    return finalPrice;
  }

  if (walletCreditApplied > 0) {
    return walletCreditApplied;
  }

  return 0;
};

const claimAndCreditBookingWallet = async (
  booking,
  {
    session = null,
    creditAmount,
    note,
  },
) => {
  if (!booking.userId || creditAmount <= 0) {
    return booking.cancelWalletCreditAmount || 0;
  }

  const claimed = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      userId: { $ne: null },
      cancelWalletCreditedAt: { $exists: false },
      status: { $in: CREDITABLE_BOOKING_STATUSES },
    },
    {
      $set: {
        cancelWalletCreditedAt: new Date(),
        cancelWalletCreditAmount: creditAmount,
      },
    },
    { session, returnDocument: "after" },
  );

  if (!claimed) {
    return booking.cancelWalletCreditAmount || 0;
  }

  try {
    await creditWallet(
      booking.userId,
      creditAmount,
      {
        reason: "booking_cancellation",
        referenceType: "booking",
        referenceId: booking._id,
        note,
      },
      session,
    );
  } catch (err) {
    // Release claim so a retry can credit; never leave prepaid money stuck.
    await Booking.updateOne(
      {
        _id: booking._id,
        cancelWalletCreditedAt: claimed.cancelWalletCreditedAt,
      },
      {
        $unset: {
          cancelWalletCreditedAt: 1,
          cancelWalletCreditAmount: 1,
        },
      },
      { session },
    );
    logError("booking wallet credit failed after claim", {
      bookingId: booking._id,
      creditAmount,
      err,
    });
    throw err;
  }

  booking.cancelWalletCreditedAt = claimed.cancelWalletCreditedAt;
  booking.cancelWalletCreditAmount = creditAmount;
  return creditAmount;
};

const creditBookingCancellation = async (booking, session = null) => {
  const creditAmount = getCancelCreditAmount(booking);
  return claimAndCreditBookingWallet(booking, {
    session,
    creditAmount,
    note: `Cancellation credit for booking on ${booking.date} ${booking.startTime}`,
  });
};

const creditBookingNoShow = async (booking, session = null) => {
  const creditAmount = getCancelCreditAmount(booking, {
    ignoreLateWindow: true,
  });
  return claimAndCreditBookingWallet(booking, {
    session,
    creditAmount,
    note: `No-show credit for booking on ${booking.date} ${booking.startTime}`,
  });
};

const REASON_LABELS = {
  unfulfilled_payment: "Booking failed — credited",
  booking_payment: "Used for booking",
  booking_cancellation: "Booking cancelled",
  admin_adjustment: "Account adjustment",
};

const serializeWalletTransaction = (tx) => ({
  id: tx._id,
  type: tx.type,
  amount: roundMoney(tx.amount),
  balanceAfter: roundMoney(tx.balanceAfter),
  reason: tx.reason,
  reasonLabel: REASON_LABELS[tx.reason] || tx.reason,
  note: tx.note || null,
  createdAt: tx.createdAt,
});

const getWalletHistory = async (userId, { limit = 50, page = 1 } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;

  const [balance, transactions, total] = await Promise.all([
    getWalletBalance(userId),
    WalletTransaction.find({ userId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    WalletTransaction.countDocuments({ userId }),
  ]);

  return {
    balance,
    transactions: transactions.map(serializeWalletTransaction),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      hasMore: skip + transactions.length < total,
    },
  };
};

module.exports = {
  WalletServiceError,
  roundMoney,
  getWalletBalance,
  creditWallet,
  debitWallet,
  resolveWalletCredit,
  getCancelCreditAmount,
  creditBookingCancellation,
  creditBookingNoShow,
  isLateCancelWindow,
  LATE_CANCEL_HOURS,
  getWalletHistory,
  REASON_LABELS,
};
