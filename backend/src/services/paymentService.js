const crypto = require("crypto");
const PaymentOrder = require("../models/PaymentOrder");
const WebhookEvent = require("../models/WebhookEvent");
const { getRazorpayKeyId } = require("../config/razorpay");
const {
  PAYMENT_ORDER_STATUS,
  PAYMENT_DISPUTE_STATUS,
  PAYMENT_ORDER_TTL_MINUTES,
  PAYMENT_PROCESSING_STALE_MS,
  MIN_AMOUNT_PAISE,
} = require("../constants/paymentStatus");
const {
  warn: logWarn,
  info: logInfo,
  error: logError,
} = require("../utils/logger");
const {
  BookingServiceError,
  prepareBooking,
  createBookingFromPrepared,
  createCheckoutHold,
  confirmCheckoutHold,
  releaseCheckoutHold,
  forgetReleasedHold,
} = require("./bookingService");
const {
  RazorpayServiceError,
  isRazorpayConfigured,
  verifyPaymentSignature,
  createOrder,
  assertPaymentCapturedForOrder,
  fetchOrderPayments,
} = require("./razorpayService");
const { creditWallet, WalletServiceError } = require("./walletService");

class PaymentServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const generateReferenceId = () => {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `HO-${ts}-${rand}`;
};

const buildBookingFingerprint = (userId, draft) => {
  const payload = {
    userId: userId.toString(),
    shopId: draft.shopId?.toString(),
    barberId: draft.barberId?.toString() || "any",
    date: draft.date,
    startTime: draft.startTime,
    serviceNames: [...(draft.serviceNames || [])].sort(),
    bookingMode: draft.bookingMode || "schedule",
    applyWalletCredit: Boolean(draft.applyWalletCredit),
    walletCreditToUse: draft.walletCreditToUse ?? null,
  };
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
};

const getAmountDuePaise = (pricing) =>
  Math.round((pricing.amountDue ?? pricing.finalPrice) * 100);

const creditCapturedPaymentToWallet = async (paymentOrder, note) => {
  if (paymentOrder.walletCreditedAt) {
    return paymentOrder.walletCreditedAmount || 0;
  }

  const creditAmount = paymentOrder.amountPaise / 100;
  if (creditAmount <= 0) return 0;

  const claimed = await PaymentOrder.findOneAndUpdate(
    {
      _id: paymentOrder._id,
      walletCreditedAt: { $exists: false },
    },
    {
      $set: {
        walletCreditedAt: new Date(),
        walletCreditedAmount: creditAmount,
      },
    },
    { returnDocument: "after" },
  );

  if (!claimed) {
    return paymentOrder.walletCreditedAmount || 0;
  }

  try {
    await creditWallet(paymentOrder.userId, creditAmount, {
      reason: "unfulfilled_payment",
      referenceType: "payment_order",
      referenceId: paymentOrder._id,
      note,
    });
  } catch (err) {
    await PaymentOrder.updateOne(
      {
        _id: paymentOrder._id,
        walletCreditedAt: claimed.walletCreditedAt,
      },
      {
        $unset: {
          walletCreditedAt: 1,
          walletCreditedAmount: 1,
        },
      },
    );
    logError("creditCapturedPaymentToWallet failed after claim", {
      paymentOrderId: paymentOrder._id,
      creditAmount,
      err,
    });
    throw err;
  }

  paymentOrder.walletCreditedAt = claimed.walletCreditedAt;
  paymentOrder.walletCreditedAmount = creditAmount;
  return creditAmount;
};

const isOrderExpired = (paymentOrder) =>
  paymentOrder.expiresAt && paymentOrder.expiresAt < new Date();

/** Closes an unpaid order and frees its time. Does nothing if it moved on. */
const markOrderExpired = async (paymentOrder, reason) => {
  const result = await PaymentOrder.updateOne(
    { _id: paymentOrder._id, status: paymentOrder.status },
    {
      $set: {
        status: PAYMENT_ORDER_STATUS.EXPIRED,
        ...(reason ? { failureReason: reason } : {}),
      },
      $unset: { processingAt: 1 },
    },
  );
  if (!result.modifiedCount) return false;
  paymentOrder.status = PAYMENT_ORDER_STATUS.EXPIRED;
  await releaseCheckoutHold(paymentOrder._id);
  return true;
};

const serializePaymentOrder = (paymentOrder, extras = {}) => ({
  id: paymentOrder._id,
  referenceId: paymentOrder.referenceId,
  razorpayOrderId: paymentOrder.razorpayOrderId,
  amountPaise: paymentOrder.amountPaise,
  currency: paymentOrder.currency,
  status: paymentOrder.status,
  expiresAt: paymentOrder.expiresAt,
  bookingId: paymentOrder.bookingId || null,
  failureReason: paymentOrder.failureReason || null,
  refundedAt: paymentOrder.refundedAt || null,
  amountRefundedPaise: paymentOrder.amountRefundedPaise || 0,
  disputeStatus: paymentOrder.disputeStatus || null,
  disputeId: paymentOrder.disputeId || null,
  ...extras,
});

const getPaymentConfig = () => ({
  onlinePaymentsEnabled: isRazorpayConfigured(),
  razorpayKeyId: isRazorpayConfigured() ? getRazorpayKeyId() : null,
});

const createBookingPaymentOrder = async (user, body) => {
  if (!isRazorpayConfigured()) {
    throw new PaymentServiceError(503, "Online payments are not configured.");
  }

  const bookingDraft = { ...body, paymentMethod: "ONLINE" };
  const prepared = await prepareBooking(user, bookingDraft);
  const amountDuePaise = getAmountDuePaise(prepared.pricing);

  if (
    amountDuePaise === 0 &&
    (prepared.pricing.walletCreditApplied || 0) > 0
  ) {
    const balance = await require("./walletService").getWalletBalance(user._id);
    if (balance < prepared.pricing.walletCreditApplied) {
      throw new PaymentServiceError(400, "Insufficient account credit.");
    }
    const booking = await createBookingFromPrepared(prepared, {});
    return {
      walletOnly: true,
      booking,
      prepared,
      paymentOrder: null,
      reused: false,
    };
  }

  if (amountDuePaise < MIN_AMOUNT_PAISE) {
    if (amountDuePaise > 0) {
      throw new PaymentServiceError(
        400,
        "Remaining amount is below ₹1 minimum for online payment. Use more account credit or pay the full amount online.",
      );
    }
    throw new PaymentServiceError(400, "Minimum online payment is ₹1.");
  }

  const fingerprint = buildBookingFingerprint(user._id, bookingDraft);

  const existing = await PaymentOrder.findOne({
    userId: user._id,
    fingerprint,
    status: PAYMENT_ORDER_STATUS.CREATED,
    expiresAt: { $gt: new Date() },
  });

  if (existing) {
    if (getAmountDuePaise(prepared.pricing) !== existing.amountPaise) {
      await markOrderExpired(existing);
    } else {
      try {
        await createCheckoutHold(prepared, existing._id);
      } catch (holdErr) {
        if (holdErr instanceof BookingServiceError) throw holdErr;
        throw holdErr;
      }
      return {
        paymentOrder: existing,
        prepared,
        reused: true,
        walletOnly: false,
      };
    }
  }

  try {
    const referenceId = generateReferenceId();
    const razorpayOrder = await createOrder({
      amountPaise: amountDuePaise,
      currency: "INR",
      receipt: referenceId,
      notes: {
        referenceId,
        userId: user._id.toString(),
        shopId: prepared.shopId.toString(),
        date: prepared.date,
        startTime: prepared.startTime,
      },
    });

    const expiresAt = new Date(
      Date.now() + PAYMENT_ORDER_TTL_MINUTES * 60 * 1000,
    );

    try {
      const paymentOrder = await PaymentOrder.create({
        referenceId,
        fingerprint,
        userId: user._id,
        shopId: prepared.shopId,
        razorpayOrderId: razorpayOrder.id,
        amountPaise: amountDuePaise,
        currency: razorpayOrder.currency || "INR",
        status: PAYMENT_ORDER_STATUS.CREATED,
        bookingDraft: {
          ...bookingDraft,
          applyWalletCredit: false,
          walletCreditToUse: prepared.pricing.walletCreditApplied || 0,
        },
        pricing: prepared.pricing,
        expiresAt,
      });

      try {
        await createCheckoutHold(prepared, paymentOrder._id);
      } catch (holdErr) {
        paymentOrder.status = PAYMENT_ORDER_STATUS.EXPIRED;
        paymentOrder.failureReason = "slot_hold_failed";
        await paymentOrder.save();
        throw holdErr;
      }

      return { paymentOrder, prepared, reused: false, walletOnly: false };
    } catch (createError) {
      if (createError?.code === 11000) {
        const raced = await PaymentOrder.findOne({
          userId: user._id,
          fingerprint,
          status: PAYMENT_ORDER_STATUS.CREATED,
          expiresAt: { $gt: new Date() },
        });
        if (raced) {
          await createCheckoutHold(prepared, raced._id);
          return { paymentOrder: raced, prepared, reused: true, walletOnly: false };
        }
      }
      throw createError;
    }
  } catch (error) {
    if (error instanceof BookingServiceError) throw error;
    throw error;
  }
};

const isProcessingLockStale = (paymentOrder) =>
  !paymentOrder.processingAt ||
  Date.now() - paymentOrder.processingAt.getTime() >
    PAYMENT_PROCESSING_STALE_MS;

/** Money may still arrive for it, or has arrived and is not dealt with yet. */
const isUnsettled = (paymentOrder) =>
  !paymentOrder.bookingId &&
  !paymentOrder.walletCreditedAt &&
  (paymentOrder.status === PAYMENT_ORDER_STATUS.CREATED ||
    (paymentOrder.status === PAYMENT_ORDER_STATUS.PROCESSING &&
      isProcessingLockStale(paymentOrder)));

/** The captured payment Razorpay holds for this order, if there is one. */
const findCapturedPayment = async (paymentOrder) => {
  try {
    const list = await fetchOrderPayments(paymentOrder.razorpayOrderId);
    return (list?.items || []).find((p) => p.status === "captured") || null;
  } catch (error) {
    // An order made with other keys, such as the test keys.
    if (error?.statusCode === 400 || error?.statusCode === 404) return null;
    throw new RazorpayServiceError("Unable to check payment with Razorpay.");
  }
};

/** Settles the order if Razorpay has money for it. False if it has none. */
const settleIfPaid = async (paymentOrder) => {
  const payment = await findCapturedPayment(paymentOrder);
  if (!payment) return false;
  try {
    await settlePaymentOrder(paymentOrder, payment.id, "sweeper");
  } catch (error) {
    // Credited instead of booked is an answer too.
    if (!(error instanceof PaymentServiceError)) throw error;
    logWarn(`payment not booked for ${paymentOrder.referenceId}: ${error.message}`);
  }
  return true;
};

const getPaymentOrderForUser = async (paymentOrderId, userId) => {
  const paymentOrder = await PaymentOrder.findById(paymentOrderId);
  if (!paymentOrder) {
    throw new PaymentServiceError(404, "Payment order not found.");
  }
  if (paymentOrder.userId.toString() !== userId.toString()) {
    throw new PaymentServiceError(403, "Not authorized for this payment.");
  }
  if (!isUnsettled(paymentOrder)) return paymentOrder;

  // The customer may have paid without the app hearing of it.
  if (await settleIfPaid(paymentOrder)) {
    return PaymentOrder.findById(paymentOrderId);
  }
  if (
    paymentOrder.status === PAYMENT_ORDER_STATUS.CREATED &&
    isOrderExpired(paymentOrder)
  ) {
    await markOrderExpired(paymentOrder);
  }
  return paymentOrder;
};

const applyPricingSnapshot = (prepared, snapshot) => {
  if (!snapshot) return prepared;

  prepared.pricing.walletCreditApplied = snapshot.walletCreditApplied || 0;
  prepared.pricing.amountDue =
    snapshot.amountDue ?? snapshot.finalPrice ?? prepared.pricing.finalPrice;

  return prepared;
};

/** Books the visit a captured payment was made for. */
const bookPaidOrder = async (paymentOrder, razorpayPaymentId, user) => {
  const Booking = require("../models/Booking");
  const paymentMeta = {
    razorpayOrderId: paymentOrder.razorpayOrderId,
    razorpayPaymentId,
    paymentOrderId: paymentOrder._id,
    notes: paymentOrder.bookingDraft?.notes,
  };

  const held = await confirmCheckoutHold(paymentOrder._id, paymentMeta);
  if (held) return held;

  // Booked on an earlier try that could not be written down.
  const existing = await Booking.findOne({
    paymentOrderId: paymentOrder._id,
    status: { $nin: ["cancelled", "blocked"] },
  });
  if (existing) return existing;

  // The time was given back. A customer who booked again since wants only that.
  const replaced = await Booking.exists({
    userId: paymentOrder.userId,
    createdAt: { $gt: paymentOrder.createdAt },
    status: { $nin: ["cancelled", "blocked"] },
  });
  if (replaced) {
    throw new PaymentServiceError(409, "Another booking was made meanwhile.");
  }

  await forgetReleasedHold(paymentOrder._id);
  const {
    applyWalletCredit: _applyWalletCredit,
    walletCreditToUse: _walletCreditToUse,
    ...draft
  } = paymentOrder.bookingDraft;
  const prepared = await prepareBooking(
    user,
    { ...draft, paymentMethod: "ONLINE" },
    { paidLate: true },
  );
  applyPricingSnapshot(prepared, paymentOrder.pricing);

  if (getAmountDuePaise(prepared.pricing) !== paymentOrder.amountPaise) {
    throw new PaymentServiceError(409, "Booking price changed.");
  }
  return createBookingFromPrepared(prepared, paymentMeta);
};

/** An answer that stays the same however often we try. */
const isFinalRefusal = (error) =>
  error instanceof BookingServiceError ||
  error instanceof PaymentServiceError ||
  error instanceof WalletServiceError ||
  error?.code === 11000;

const alreadyReturned = (paymentOrder) =>
  new PaymentServiceError(
    409,
    paymentOrder.walletCreditedAt
      ? `This time is no longer available. ₹${paymentOrder.walletCreditedAmount} credited to your account.`
      : "This payment was refunded.",
  );

const stillBusy = () => {
  const error = new PaymentServiceError(
    409,
    "Payment verification already in progress.",
  );
  error.retry = true;
  return error;
};

/**
 * Turns captured money into a booking, or into account credit when the visit
 * can no longer happen, even if the order ran out meanwhile. The app, the
 * webhook and the sweeper may all call it, in any order; the claim lets one
 * work and the others read the outcome.
 */
const settlePaymentOrder = async (paymentOrder, razorpayPaymentId, via) => {
  if (
    paymentOrder.status === PAYMENT_ORDER_STATUS.PAID &&
    paymentOrder.bookingId
  ) {
    if (paymentOrder.razorpayPaymentId !== razorpayPaymentId) {
      logError("one order was paid twice", {
        paymentOrderId: paymentOrder._id,
        secondPayment: razorpayPaymentId,
      });
    }
    return { paymentOrder, booking: null, duplicate: true };
  }
  if (
    paymentOrder.walletCreditedAt ||
    paymentOrder.status === PAYMENT_ORDER_STATUS.REFUNDED
  ) {
    throw alreadyReturned(paymentOrder);
  }

  await assertPaymentCapturedForOrder(paymentOrder, razorpayPaymentId);

  const claimed = await PaymentOrder.findOneAndUpdate(
    {
      _id: paymentOrder._id,
      bookingId: { $exists: false },
      walletCreditedAt: { $exists: false },
      $or: [
        {
          status: {
            $in: [
              PAYMENT_ORDER_STATUS.CREATED,
              PAYMENT_ORDER_STATUS.EXPIRED,
              PAYMENT_ORDER_STATUS.FAILED,
            ],
          },
        },
        {
          status: PAYMENT_ORDER_STATUS.PROCESSING,
          $or: [
            { processingAt: { $exists: false } },
            {
              processingAt: {
                $lte: new Date(Date.now() - PAYMENT_PROCESSING_STALE_MS),
              },
            },
          ],
        },
      ],
    },
    {
      $set: {
        status: PAYMENT_ORDER_STATUS.PROCESSING,
        processingAt: new Date(),
        razorpayPaymentId,
      },
      $unset: { failedAt: 1, failureReason: 1 },
    },
    { returnDocument: "after" },
  );

  if (!claimed) {
    const latest = await PaymentOrder.findById(paymentOrder._id);
    if (latest?.status === PAYMENT_ORDER_STATUS.PAID && latest.bookingId) {
      return { paymentOrder: latest, booking: null, duplicate: true };
    }
    if (latest?.walletCreditedAt) throw alreadyReturned(latest);
    throw stillBusy();
  }

  const fail = async (failureReason) => {
    claimed.status = PAYMENT_ORDER_STATUS.FAILED;
    claimed.failedAt = new Date();
    claimed.failureReason = failureReason;
    claimed.processingAt = undefined;
    await claimed.save();
    await releaseCheckoutHold(claimed._id);
  };

  try {
    const user = await require("../models/User").findById(claimed.userId);
    if (!user || user.deletedAt) {
      // Nobody could use account credit, so a person has to refund it.
      logError("payment from a deleted account, refund it in Razorpay", {
        paymentOrderId: claimed._id,
        razorpayPaymentId,
      });
      await fail("account_deleted: refund this payment in Razorpay");
      throw new PaymentServiceError(
        409,
        "The account was deleted. The payment will be refunded.",
      );
    }

    let booking;
    try {
      booking = await bookPaidOrder(claimed, razorpayPaymentId, user);
    } catch (error) {
      if (!isFinalRefusal(error)) throw error;
      const credited = await creditCapturedPaymentToWallet(
        claimed,
        error.message || "Booking could not be completed.",
      );
      await fail(`booking_failed: ₹${credited} credited to your account`);
      throw alreadyReturned(claimed);
    }

    claimed.status = PAYMENT_ORDER_STATUS.PAID;
    claimed.bookingId = booking._id;
    claimed.paidAt = new Date();
    claimed.fulfilledVia = via;
    claimed.failureReason = undefined;
    claimed.processingAt = undefined;
    await claimed.save();
    return { paymentOrder: claimed, booking, duplicate: false };
  } catch (error) {
    // Something broke on our side: leave it ready for the next try.
    if (claimed.status === PAYMENT_ORDER_STATUS.PROCESSING) {
      await PaymentOrder.updateOne(
        { _id: claimed._id, status: PAYMENT_ORDER_STATUS.PROCESSING },
        { $unset: { processingAt: 1 } },
      );
    }
    throw error;
  }
};

const verifyAndFulfillBookingPayment = async (
  user,
  { paymentOrderId, razorpayOrderId, razorpayPaymentId, razorpaySignature },
) => {
  if (
    !paymentOrderId ||
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !razorpaySignature
  ) {
    throw new PaymentServiceError(400, "Missing payment verification fields.");
  }

  let signatureValid = false;
  try {
    signatureValid = verifyPaymentSignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    throw new PaymentServiceError(400, "Invalid payment signature.");
  }

  const paymentOrder = await PaymentOrder.findById(paymentOrderId);
  if (!paymentOrder) {
    throw new PaymentServiceError(404, "Payment order not found.");
  }
  if (paymentOrder.userId.toString() !== user._id.toString()) {
    throw new PaymentServiceError(403, "Not authorized for this payment.");
  }
  if (paymentOrder.razorpayOrderId !== razorpayOrderId) {
    throw new PaymentServiceError(400, "Order ID mismatch.");
  }

  return settlePaymentOrder(paymentOrder, razorpayPaymentId, "client_verify");
};

const markWebhookProcessed = async (eventId, patch = {}) => {
  await WebhookEvent.findOneAndUpdate(
    { eventId },
    { processed: true, processedAt: new Date(), ...patch },
  );
};

const touchPaymentOrderWebhook = (paymentOrder, eventType) => {
  paymentOrder.lastWebhookEvent = eventType;
  paymentOrder.lastWebhookAt = new Date();
};

const findPaymentOrderFromWebhook = async (event) => {
  const payment = event?.payload?.payment?.entity;
  const refund = event?.payload?.refund?.entity;
  const dispute = event?.payload?.dispute?.entity;

  if (payment?.order_id) {
    const byOrder = await PaymentOrder.findOne({
      razorpayOrderId: payment.order_id,
    });
    if (byOrder) return { paymentOrder: byOrder, payment, refund, dispute };
  }

  const paymentId =
    payment?.id || refund?.payment_id || dispute?.payment_id || null;

  if (paymentId) {
    const byPayment = await PaymentOrder.findOne({
      razorpayPaymentId: paymentId,
    });
    if (byPayment) return { paymentOrder: byPayment, payment, refund, dispute };
  }

  return { paymentOrder: null, payment, refund, dispute };
};

const handlePaymentFailedWebhook = async (paymentOrder, payment, eventType) => {
  touchPaymentOrderWebhook(paymentOrder, eventType);

  // The customer can try again in the same window, so the order stays open.
  if (paymentOrder.status === PAYMENT_ORDER_STATUS.CREATED) {
    paymentOrder.failureReason =
      payment?.error_description ||
      payment?.error_reason ||
      payment?.error_code ||
      "Payment failed at gateway";
  }
  await paymentOrder.save();
  return { handled: true, status: paymentOrder.status };
};

const handlePaymentAuthorizedWebhook = async (paymentOrder, payment, eventType) => {
  // Not money yet, and this try may still fail: nothing is remembered about it.
  touchPaymentOrderWebhook(paymentOrder, eventType);
  await paymentOrder.save();
  return { handled: true, reason: "authorized_awaiting_capture" };
};

/**
 * Refund policy (HairOne):
 * - Customer refunds for cancel / unfulfilled bookings are wallet credits only.
 * - We never initiate a Razorpay refund for amounts already (or about to be) wallet-credited.
 * - refund.* webhooks are recorded for ops visibility; they must NEVER credit the wallet again.
 */
const handleRefundWebhook = async (paymentOrder, refund, eventType) => {
  touchPaymentOrderWebhook(paymentOrder, eventType);

  const refundId = refund?.id;
  const amountRefunded = Number(refund?.amount) || 0;
  const refundStatus = refund?.status; // created | processed | failed

  let bookingCancelCredited = false;
  if (paymentOrder.bookingId) {
    const linkedBooking = await require("../models/Booking")
      .findById(paymentOrder.bookingId)
      .select("cancelWalletCreditedAt cancelWalletCreditAmount");
    bookingCancelCredited = Boolean(linkedBooking?.cancelWalletCreditedAt);
  }

  const walletAlreadyCredited =
    Boolean(paymentOrder.walletCreditedAt) || bookingCancelCredited;

  if (eventType === "refund.failed") {
    paymentOrder.failureReason = `refund_failed:${refundId || "unknown"}`;
    await paymentOrder.save();
    logWarn(
      `refund_failed webhook for order ${paymentOrder.referenceId} refund=${refundId}`,
    );
    return { handled: true, reason: "refund_failed", refundId };
  }

  if (refundId) paymentOrder.razorpayRefundId = refundId;
  if (amountRefunded > 0) {
    paymentOrder.amountRefundedPaise = Math.max(
      paymentOrder.amountRefundedPaise || 0,
      amountRefunded,
    );
  }

  if (
    refundStatus === "processed" ||
    eventType === "refund.processed" ||
    eventType === "refund.created"
  ) {
    paymentOrder.refundedAt = paymentOrder.refundedAt || new Date();

    if (walletAlreadyCredited) {
      // Gateway refund + wallet credit = customer paid twice-back. Never wallet-credit here.
      paymentOrder.failureReason = `gateway_refund_after_wallet_credit:${refundId || "unknown"}`;
      await paymentOrder.save();
      logWarn(
        `DOUBLE PAYOUT RISK: gateway refund after wallet credit on ${paymentOrder.referenceId} refund=${refundId} wallet₹${paymentOrder.walletCreditedAmount}`,
      );
      return {
        handled: true,
        reason: "gateway_refund_after_wallet_credit",
        alert: true,
        refundId,
        walletCreditedAmount: paymentOrder.walletCreditedAmount,
      };
    }

    if (
      paymentOrder.status === PAYMENT_ORDER_STATUS.PAID ||
      paymentOrder.status === PAYMENT_ORDER_STATUS.FAILED
    ) {
      paymentOrder.status = PAYMENT_ORDER_STATUS.REFUNDED;
    }
    paymentOrder.failureReason =
      paymentOrder.failureReason ||
      `refunded_via_gateway:${refundId || "unknown"}`;
  }

  await paymentOrder.save();
  logInfo(
    `refund webhook ${eventType} → order ${paymentOrder.referenceId} refund=${refundId}`,
  );
  return {
    handled: true,
    status: paymentOrder.status,
    refundId,
    amountRefundedPaise: paymentOrder.amountRefundedPaise,
  };
};

const mapDisputeEventToStatus = (eventType) => {
  switch (eventType) {
    case "payment.dispute.created":
      return PAYMENT_DISPUTE_STATUS.OPEN;
    case "payment.dispute.under_review":
      return PAYMENT_DISPUTE_STATUS.UNDER_REVIEW;
    case "payment.dispute.action_required":
      return PAYMENT_DISPUTE_STATUS.ACTION_REQUIRED;
    case "payment.dispute.won":
      return PAYMENT_DISPUTE_STATUS.WON;
    case "payment.dispute.lost":
      return PAYMENT_DISPUTE_STATUS.LOST;
    case "payment.dispute.closed":
      return PAYMENT_DISPUTE_STATUS.CLOSED;
    default:
      return PAYMENT_DISPUTE_STATUS.OPEN;
  }
};

const handleDisputeWebhook = async (paymentOrder, dispute, eventType) => {
  touchPaymentOrderWebhook(paymentOrder, eventType);
  paymentOrder.disputeId = dispute?.id || paymentOrder.disputeId;
  paymentOrder.disputeStatus = mapDisputeEventToStatus(eventType);
  await paymentOrder.save();

  logWarn(
    `dispute webhook ${eventType} → order ${paymentOrder.referenceId} dispute=${paymentOrder.disputeId} status=${paymentOrder.disputeStatus}`,
  );

  return {
    handled: true,
    disputeId: paymentOrder.disputeId,
    disputeStatus: paymentOrder.disputeStatus,
  };
};

const handlePaymentCapturedWebhook = async (eventId, paymentOrder, payment) => {
  touchPaymentOrderWebhook(paymentOrder, "payment.captured");
  await paymentOrder.save();

  try {
    const { paymentOrder: settled, duplicate } = await settlePaymentOrder(
      paymentOrder,
      payment.id,
      "webhook",
    );
    await markWebhookProcessed(eventId);
    return duplicate
      ? { duplicate: true, bookingId: settled.bookingId }
      : { handled: true, bookingId: settled.bookingId };
  } catch (error) {
    if (error instanceof PaymentServiceError && !error.retry) {
      await markWebhookProcessed(eventId, { error: error.message });
      return { handled: true, reason: error.message };
    }
    // Answering with an error makes Razorpay send it again.
    await WebhookEvent.findOneAndUpdate(
      { eventId },
      { processed: false, error: error.message },
    );
    throw error;
  }
};

const processWebhookEvent = async (event, eventId) => {
  if (!eventId || !event?.event) {
    throw new PaymentServiceError(400, "Invalid webhook payload.");
  }

  const existing = await WebhookEvent.findOne({ eventId });
  if (existing?.processed) {
    return { duplicate: true };
  }

  const paymentEntity = event?.payload?.payment?.entity;
  const refundEntity = event?.payload?.refund?.entity;
  const disputeEntity = event?.payload?.dispute?.entity;

  if (!existing) {
    await WebhookEvent.create({
      eventId,
      eventType: event.event,
      razorpayOrderId:
        paymentEntity?.order_id || undefined,
      razorpayPaymentId:
        paymentEntity?.id ||
        refundEntity?.payment_id ||
        disputeEntity?.payment_id ||
        undefined,
    });
  }

  const eventType = event.event;
  const { paymentOrder, payment, refund, dispute } =
    await findPaymentOrderFromWebhook(event);

  // Captured needs order_id on payment entity
  if (eventType === "payment.captured") {
    if (!payment?.order_id || !payment?.id) {
      throw new PaymentServiceError(400, "Incomplete payment webhook payload.");
    }
    if (!paymentOrder) {
      await markWebhookProcessed(eventId, { error: "order_not_found" });
      return { handled: false, reason: "order_not_found" };
    }
    return handlePaymentCapturedWebhook(eventId, paymentOrder, payment);
  }

  if (!paymentOrder) {
    await markWebhookProcessed(eventId, { error: "order_not_found" });
    return { handled: false, reason: "order_not_found" };
  }

  let result;
  switch (eventType) {
    case "payment.failed":
      result = await handlePaymentFailedWebhook(paymentOrder, payment, eventType);
      break;
    case "payment.authorized":
      result = await handlePaymentAuthorizedWebhook(
        paymentOrder,
        payment,
        eventType,
      );
      break;
    case "refund.created":
    case "refund.processed":
    case "refund.failed":
      result = await handleRefundWebhook(paymentOrder, refund, eventType);
      break;
    case "payment.dispute.created":
    case "payment.dispute.under_review":
    case "payment.dispute.action_required":
    case "payment.dispute.won":
    case "payment.dispute.lost":
    case "payment.dispute.closed":
      result = await handleDisputeWebhook(paymentOrder, dispute, eventType);
      break;
    default:
      await markWebhookProcessed(eventId);
      return { handled: false, reason: "ignored_event_type", eventType };
  }

  await markWebhookProcessed(eventId);
  return result;
};

/** How long a time stays held when Razorpay cannot tell if it was paid. */
const LONGEST_HOLD_MS = 60 * 60 * 1000;

/**
 * Closes abandoned checkouts. Razorpay is asked first, because a payment may
 * have arrived without the app or a webhook telling us.
 */
const expireStalePaymentOrders = async () => {
  const now = Date.now();

  // Credited, but stopped before the order said so.
  await PaymentOrder.updateMany(
    {
      status: PAYMENT_ORDER_STATUS.PROCESSING,
      walletCreditedAt: { $exists: true },
    },
    { $set: { status: PAYMENT_ORDER_STATUS.FAILED } },
  );

  const due = await PaymentOrder.find({
    status: {
      $in: [PAYMENT_ORDER_STATUS.CREATED, PAYMENT_ORDER_STATUS.PROCESSING],
    },
    expiresAt: { $lte: new Date(now) },
    bookingId: { $exists: false },
    $or: [
      { processingAt: { $exists: false } },
      { processingAt: { $lte: new Date(now - PAYMENT_PROCESSING_STALE_MS) } },
    ],
  })
    .sort({ expiresAt: 1 })
    .limit(200);

  let settled = 0;
  let expired = 0;

  for (const order of due) {
    try {
      if (await settleIfPaid(order)) {
        settled += 1;
      } else if (await markOrderExpired(order, "expired_by_sweeper")) {
        expired += 1;
      }
    } catch (err) {
      logError("expireStalePaymentOrders item failed", {
        paymentOrderId: order._id,
        err,
      });
      if (now - order.expiresAt.getTime() >= LONGEST_HOLD_MS) {
        await releaseCheckoutHold(order._id);
      }
    }
  }

  // Times still held for orders that are already closed.
  const holds = await require("../models/Booking")
    .find({
      status: "blocked",
      type: "blocked",
      activeBooking: true,
      paymentOrderId: { $exists: true },
    })
    .select("paymentOrderId")
    .limit(500);
  const closed = holds.length
    ? await PaymentOrder.find({
        _id: { $in: holds.map((hold) => hold.paymentOrderId) },
        status: {
          $in: [
            PAYMENT_ORDER_STATUS.FAILED,
            PAYMENT_ORDER_STATUS.EXPIRED,
            PAYMENT_ORDER_STATUS.REFUNDED,
          ],
        },
      }).select("_id")
    : [];
  for (const order of closed) await releaseCheckoutHold(order._id);

  const total = settled + expired + closed.length;
  if (total > 0) {
    logInfo("payment TTL sweeper", { settled, expired, freed: closed.length });
  }
  return { settled, expired, freed: closed.length, total };
};

module.exports = {
  PaymentServiceError,
  getPaymentConfig,
  createBookingPaymentOrder,
  getPaymentOrderForUser,
  verifyAndFulfillBookingPayment,
  processWebhookEvent,
  serializePaymentOrder,
  expireStalePaymentOrders,
};
