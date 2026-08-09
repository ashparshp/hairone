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
} = require("./bookingService");
const {
  RazorpayServiceError,
  isRazorpayConfigured,
  verifyPaymentSignature,
  createOrder,
  assertPaymentCapturedForOrder,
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

const markOrderExpired = async (paymentOrder) => {
  if (paymentOrder.status !== PAYMENT_ORDER_STATUS.CREATED) return paymentOrder;
  paymentOrder.status = PAYMENT_ORDER_STATUS.EXPIRED;
  await paymentOrder.save();
  return paymentOrder;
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
      existing.status = PAYMENT_ORDER_STATUS.EXPIRED;
      await existing.save();
      await releaseCheckoutHold(existing._id);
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

const getPaymentOrderForUser = async (paymentOrderId, userId) => {
  const paymentOrder = await PaymentOrder.findById(paymentOrderId);
  if (!paymentOrder) {
    throw new PaymentServiceError(404, "Payment order not found.");
  }
  if (paymentOrder.userId.toString() !== userId.toString()) {
    throw new PaymentServiceError(403, "Not authorized for this payment.");
  }
  if (
    paymentOrder.status === PAYMENT_ORDER_STATUS.CREATED &&
    isOrderExpired(paymentOrder)
  ) {
    await markOrderExpired(paymentOrder);
  }
  return paymentOrder;
};

const isProcessingLockStale = (paymentOrder) =>
  !paymentOrder.processingAt ||
  Date.now() - paymentOrder.processingAt.getTime() >
    PAYMENT_PROCESSING_STALE_MS;

const tryClaimPaymentOrderForFulfillment = async (paymentOrder) => {
  if (
    paymentOrder.status === PAYMENT_ORDER_STATUS.PAID &&
    paymentOrder.bookingId
  ) {
    return { paymentOrder, alreadyPaid: true, locked: false };
  }

  if (
    paymentOrder.status === PAYMENT_ORDER_STATUS.CREATED &&
    isOrderExpired(paymentOrder)
  ) {
    await markOrderExpired(paymentOrder);
    throw new PaymentServiceError(
      400,
      "Payment order expired. Please start checkout again.",
    );
  }

  if (paymentOrder.status === PAYMENT_ORDER_STATUS.PROCESSING) {
    if (!isProcessingLockStale(paymentOrder)) {
      return { paymentOrder, alreadyPaid: false, locked: true };
    }
  }

  // FAILED is recoverable when Razorpay later reports a capture (racey webhooks).
  const claimableStatuses = [
    PAYMENT_ORDER_STATUS.CREATED,
    PAYMENT_ORDER_STATUS.PROCESSING,
    PAYMENT_ORDER_STATUS.FAILED,
  ];

  if (!claimableStatuses.includes(paymentOrder.status)) {
    throw new PaymentServiceError(400, "Payment order is no longer valid.");
  }

  const claimed = await PaymentOrder.findOneAndUpdate(
    {
      _id: paymentOrder._id,
      status: { $in: claimableStatuses },
      bookingId: { $exists: false },
    },
    {
      $set: {
        status: PAYMENT_ORDER_STATUS.PROCESSING,
        processingAt: new Date(),
      },
      $unset: { failedAt: 1, failureReason: 1 },
    },
    { returnDocument: "after" },
  );

  if (!claimed) {
    const refreshed = await PaymentOrder.findById(paymentOrder._id);
    if (
      refreshed?.status === PAYMENT_ORDER_STATUS.PAID &&
      refreshed.bookingId
    ) {
      return { paymentOrder: refreshed, alreadyPaid: true, locked: false };
    }
    return {
      paymentOrder: refreshed || paymentOrder,
      alreadyPaid: false,
      locked: true,
    };
  }

  return { paymentOrder: claimed, alreadyPaid: false, locked: false };
};

const claimPaymentOrderForProcessing = async (
  paymentOrderId,
  userId,
  razorpayOrderId,
) => {
  const paymentOrder = await PaymentOrder.findById(paymentOrderId);
  if (!paymentOrder) {
    throw new PaymentServiceError(404, "Payment order not found.");
  }

  if (paymentOrder.userId.toString() !== userId.toString()) {
    throw new PaymentServiceError(403, "Not authorized for this payment.");
  }

  if (paymentOrder.razorpayOrderId !== razorpayOrderId) {
    throw new PaymentServiceError(400, "Order ID mismatch.");
  }

  const claim = await tryClaimPaymentOrderForFulfillment(paymentOrder);
  if (claim.locked) {
    throw new PaymentServiceError(
      409,
      "Payment verification already in progress.",
    );
  }
  return claim;
};

const applyPricingSnapshot = (prepared, snapshot) => {
  if (!snapshot) return prepared;

  prepared.pricing.walletCreditApplied = snapshot.walletCreditApplied || 0;
  prepared.pricing.amountDue =
    snapshot.amountDue ?? snapshot.finalPrice ?? prepared.pricing.finalPrice;

  return prepared;
};

const fulfillPaymentOrder = async (
  paymentOrder,
  razorpayPaymentId,
  user,
  fulfilledVia,
) => {
  if (paymentOrder.bookingId) {
    const existingBooking = await require("../models/Booking").findById(
      paymentOrder.bookingId,
    );
    if (existingBooking) return existingBooking;
  }

  await assertPaymentCapturedForOrder(paymentOrder, razorpayPaymentId);

  if (!paymentOrder.razorpayPaymentId) {
    paymentOrder.razorpayPaymentId = razorpayPaymentId;
    await paymentOrder.save();
  } else if (paymentOrder.razorpayPaymentId !== razorpayPaymentId) {
    throw new PaymentServiceError(400, "Payment ID mismatch.");
  }

  const {
    applyWalletCredit: _applyWalletCredit,
    walletCreditToUse: _walletCreditToUse,
    ...bookingDraftForPrepare
  } = paymentOrder.bookingDraft;

  const prepared = await prepareBooking(user, {
    ...bookingDraftForPrepare,
    paymentMethod: "ONLINE",
  });

  applyPricingSnapshot(prepared, paymentOrder.pricing);

  if (
    Math.round(
      (prepared.pricing.amountDue ?? prepared.pricing.finalPrice) * 100,
    ) !== paymentOrder.amountPaise
  ) {
    throw new PaymentServiceError(400, "Booking price changed. Please retry checkout.");
  }

  if ((prepared.pricing.walletCreditApplied || 0) > 0) {
    const balance = await require("./walletService").getWalletBalance(
      paymentOrder.userId,
    );
    if (balance < prepared.pricing.walletCreditApplied) {
      throw new PaymentServiceError(
        400,
        "Insufficient account credit for this payment order. Please start checkout again.",
      );
    }
  }

  const paymentMeta = {
    razorpayOrderId: paymentOrder.razorpayOrderId,
    razorpayPaymentId,
    paymentOrderId: paymentOrder._id,
  };

  let booking = await confirmCheckoutHold(paymentOrder._id, prepared, paymentMeta);
  if (!booking) {
    booking = await createBookingFromPrepared(prepared, paymentMeta).catch(
      async (error) => {
        if (error?.code === 11000 || error?.status === 409) {
          const existingBooking = await require("../models/Booking").findOne({
            paymentOrderId: paymentOrder._id,
            status: { $nin: ["cancelled", "blocked"] },
          });
          if (existingBooking) return existingBooking;
        }
        throw error;
      },
    );
  }

  paymentOrder.status = PAYMENT_ORDER_STATUS.PAID;
  paymentOrder.razorpayPaymentId = razorpayPaymentId;
  paymentOrder.bookingId = booking._id;
  paymentOrder.paidAt = new Date();
  paymentOrder.fulfilledVia = fulfilledVia;
  paymentOrder.failureReason = undefined;
  await paymentOrder.save();

  return booking;
};

const handleFulfillmentError = async (paymentOrder, error) => {
  const paymentCaptured = Boolean(paymentOrder.razorpayPaymentId);

  if (error instanceof RazorpayServiceError || !paymentCaptured) {
    paymentOrder.status = PAYMENT_ORDER_STATUS.CREATED;
    paymentOrder.processingAt = undefined;
    paymentOrder.failureReason = undefined;
  } else if (paymentCaptured) {
    const credited = await creditCapturedPaymentToWallet(
      paymentOrder,
      error?.message || "Booking could not be completed.",
    );
    paymentOrder.status = PAYMENT_ORDER_STATUS.FAILED;
    paymentOrder.failedAt = new Date();
    paymentOrder.failureReason =
      credited > 0
        ? `booking_failed: ₹${credited} credited to your account`
        : `booking_failed: ${error?.message || "Booking could not be completed."}`;
    paymentOrder.processingAt = undefined;
    await releaseCheckoutHold(paymentOrder._id);
  } else {
    paymentOrder.status = PAYMENT_ORDER_STATUS.FAILED;
    paymentOrder.failedAt = new Date();
    paymentOrder.failureReason = error?.message || "Payment failed.";
    paymentOrder.processingAt = undefined;
  }

  await paymentOrder.save();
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

  const { paymentOrder, alreadyPaid } = await claimPaymentOrderForProcessing(
    paymentOrderId,
    user._id,
    razorpayOrderId,
  );

  if (alreadyPaid) {
    return { paymentOrder, booking: null, duplicate: true };
  }

  try {
    const booking = await fulfillPaymentOrder(
      paymentOrder,
      razorpayPaymentId,
      user,
      "client_verify",
    );
    return { paymentOrder, booking, duplicate: false };
  } catch (error) {
    await handleFulfillmentError(paymentOrder, error);

    if (error instanceof RazorpayServiceError) {
      throw new PaymentServiceError(error.status, error.message);
    }

    throw error;
  }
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

  // Don't downgrade a successful capture / refund
  if (
    paymentOrder.status === PAYMENT_ORDER_STATUS.PAID ||
    paymentOrder.status === PAYMENT_ORDER_STATUS.REFUNDED
  ) {
    await paymentOrder.save();
    return { handled: true, reason: "already_terminal", status: paymentOrder.status };
  }

  // If gateway entity is already captured/authorized, ignore the failed event.
  const gatewayStatus = String(payment?.status || "").toLowerCase();
  if (gatewayStatus === "captured" || gatewayStatus === "authorized") {
    logWarn(
      `payment_failed ignored — gateway status=${gatewayStatus} for ${paymentOrder.referenceId}`,
    );
    await paymentOrder.save();
    return { handled: true, reason: "ignored_gateway_success", status: paymentOrder.status };
  }

  // Don't mark FAILED while fulfillment is actively running.
  if (
    paymentOrder.status === PAYMENT_ORDER_STATUS.PROCESSING &&
    !isProcessingLockStale(paymentOrder)
  ) {
    await paymentOrder.save();
    return { handled: true, reason: "fulfillment_in_progress", status: paymentOrder.status };
  }

  const reason =
    payment?.error_description ||
    payment?.error_reason ||
    payment?.error_code ||
    "Payment failed at gateway";

  paymentOrder.status = PAYMENT_ORDER_STATUS.FAILED;
  paymentOrder.failedAt = paymentOrder.failedAt || new Date();
  paymentOrder.failureReason = reason;
  paymentOrder.processingAt = undefined;
  // Do not store a failed payment id as razorpayPaymentId — that blocks TTL
  // remediation paths that treat payment id as "money captured".
  await paymentOrder.save();

  logInfo(`payment_failed webhook → order ${paymentOrder.referenceId}: ${reason}`);
  return { handled: true, status: PAYMENT_ORDER_STATUS.FAILED };
};

const handlePaymentAuthorizedWebhook = async (paymentOrder, payment, eventType) => {
  touchPaymentOrderWebhook(paymentOrder, eventType);
  if (payment?.id && !paymentOrder.razorpayPaymentId) {
    paymentOrder.razorpayPaymentId = payment.id;
  }
  await paymentOrder.save();
  // Capture (or client verify) will fulfill — acknowledge only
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
  if (paymentOrder.status === PAYMENT_ORDER_STATUS.PAID && paymentOrder.bookingId) {
    await markWebhookProcessed(eventId);
    return { duplicate: true, bookingId: paymentOrder.bookingId };
  }

  if (paymentOrder.status === PAYMENT_ORDER_STATUS.REFUNDED) {
    await markWebhookProcessed(eventId, { error: "already_refunded" });
    return { handled: false, reason: "already_refunded" };
  }

  const user = await require("../models/User").findById(paymentOrder.userId);
  if (!user) {
    throw new PaymentServiceError(404, "Payment order user not found.");
  }

  const claim = await tryClaimPaymentOrderForFulfillment(paymentOrder);
  if (claim.alreadyPaid) {
    await markWebhookProcessed(eventId);
    return { duplicate: true, bookingId: claim.paymentOrder.bookingId };
  }

  if (claim.locked) {
    await WebhookEvent.findOneAndUpdate(
      { eventId },
      { processed: false, error: "fulfillment_in_progress" },
    );
    return { handled: false, reason: "fulfillment_in_progress" };
  }

  try {
    touchPaymentOrderWebhook(claim.paymentOrder, "payment.captured");
    const booking = await fulfillPaymentOrder(
      claim.paymentOrder,
      payment.id,
      user,
      "webhook",
    );

    await markWebhookProcessed(eventId);
    return { handled: true, bookingId: booking._id };
  } catch (error) {
    await handleFulfillmentError(claim.paymentOrder, error);
    await WebhookEvent.findOneAndUpdate(
      { eventId },
      { processed: false, error: error.message },
    );
    throw error;
  }
};

const processWebhookEvent = async (event) => {
  const eventId = event?.id || `${event?.event}-${event?.created_at}`;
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

/**
 * Expire abandoned CREATED checkouts. Stuck PROCESSING with a captured
 * Razorpay payment is credited to wallet instead of silently expiring.
 */
const expireStalePaymentOrders = async () => {
  const now = new Date();
  const staleProcessingBefore = new Date(
    now.getTime() - PAYMENT_PROCESSING_STALE_MS,
  );

  // Never expire rows that already have a gateway payment id — those need
  // fulfillment or wallet credit, not a TTL wipe.
  const createdToExpire = await PaymentOrder.find({
    status: PAYMENT_ORDER_STATUS.CREATED,
    expiresAt: { $lte: now },
    bookingId: { $exists: false },
    razorpayPaymentId: { $exists: false },
  })
    .select("_id")
    .limit(200);

  const createdIds = createdToExpire.map((o) => o._id);
  let created = 0;
  if (createdIds.length > 0) {
    const createdResult = await PaymentOrder.updateMany(
      { _id: { $in: createdIds }, status: PAYMENT_ORDER_STATUS.CREATED },
      {
        $set: {
          status: PAYMENT_ORDER_STATUS.EXPIRED,
          failureReason: "expired_by_sweeper",
        },
        $unset: { processingAt: 1 },
      },
    );
    created = createdResult.modifiedCount || 0;
    for (const id of createdIds) {
      await releaseCheckoutHold(id);
    }
  }

  const staleProcessing = await PaymentOrder.find({
    status: PAYMENT_ORDER_STATUS.PROCESSING,
    expiresAt: { $lte: now },
    bookingId: { $exists: false },
    $or: [
      { processingAt: { $lte: staleProcessingBefore } },
      { processingAt: { $exists: false } },
    ],
  }).limit(100);

  let processingCredited = 0;
  let processingExpired = 0;

  for (const order of staleProcessing) {
    try {
      if (order.razorpayPaymentId) {
        const credited = await creditCapturedPaymentToWallet(
          order,
          "Checkout expired after payment — credited to your account",
        );
        order.status = PAYMENT_ORDER_STATUS.FAILED;
        order.failedAt = new Date();
        order.failureReason =
          credited > 0
            ? `expired_stale_processing: ₹${credited} credited to your account`
            : "expired_stale_processing";
        order.processingAt = undefined;
        await order.save();
        await releaseCheckoutHold(order._id);
        processingCredited += 1;
      } else {
        order.status = PAYMENT_ORDER_STATUS.EXPIRED;
        order.failureReason = "expired_stale_processing";
        order.processingAt = undefined;
        await order.save();
        await releaseCheckoutHold(order._id);
        processingExpired += 1;
      }
    } catch (err) {
      logError("expireStalePaymentOrders item failed", {
        paymentOrderId: order._id,
        err,
      });
    }
  }

  const processing = processingCredited + processingExpired;

  if (created + processing > 0) {
    logInfo("payment TTL sweeper", {
      created,
      processingCredited,
      processingExpired,
    });
  }

  return {
    created,
    processing,
    processingCredited,
    processingExpired,
    total: created + processing,
  };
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
