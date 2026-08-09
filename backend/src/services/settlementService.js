const Booking = require("../models/Booking");
const Settlement = require("../models/Settlement");
const { acquireJobLock, releaseJobLock } = require("../utils/jobLock");
const { warn: logWarn } = require("../utils/logger");

const SETTLEMENT_JOB_LOCK_KEY = "settlement-job";
const SETTLING_STALE_MS = 30 * 60 * 1000;

const roundMoney = (amount) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

/**
 * Cash booked at salon with wallet credit: platform already holds the wallet
 * slice; shop only holds amountDue. Net transfer shop↔admin:
 *   barberNet - shopCashHeld  (= walletApplied - adminNet when formulas hold)
 */
const shopCashHeld = (booking) => {
  const method = (booking.paymentMethod || "CASH").toUpperCase();
  const isCash = method === "CASH" || method === "PAY_AT_VENUE";
  if (!isCash) return 0;

  if (typeof booking.amountDue === "number") {
    return roundMoney(Math.max(0, booking.amountDue));
  }

  // Legacy rows without amountDue: full cash assumed when BARBER collected.
  if (booking.amountCollectedBy === "BARBER") {
    return roundMoney(booking.finalPrice ?? booking.totalPrice ?? 0);
  }
  return 0;
};

const bookingNetAdminToShop = (booking) => {
  const barberNet = roundMoney(booking.barberNetRevenue || 0);
  return roundMoney(barberNet - shopCashHeld(booking));
};

const pendingSettlementMatch = (cutoffDateStr) => {
  const query = {
    status: "completed",
    $and: [
      {
        $or: [
          { settlementStatus: "PENDING" },
          { settlementStatus: { $exists: false } },
        ],
      },
      {
        $or: [{ settlementId: { $exists: false } }, { settlementId: null }],
      },
    ],
  };

  if (cutoffDateStr) {
    query.date = { $lt: cutoffDateStr };
  }

  return query;
};

/** Aggregation expression: net admin→shop for one booking document. */
const settlementNetExpression = {
  $subtract: [
    { $ifNull: ["$barberNetRevenue", 0] },
    {
      $cond: [
        {
          $in: [
            { $toUpper: { $ifNull: ["$paymentMethod", "CASH"] } },
            ["CASH", "PAY_AT_VENUE"],
          ],
        },
        {
          $ifNull: [
            "$amountDue",
            {
              $cond: [
                { $eq: ["$amountCollectedBy", "BARBER"] },
                { $ifNull: ["$finalPrice", 0] },
                0,
              ],
            },
          ],
        },
        0,
      ],
    },
  ],
};

const settlementGroupStage = {
  $group: {
    _id: "$shopId",
    bookings: { $push: "$_id" },
    minDate: { $min: "$date" },
    maxDate: { $max: "$date" },
    totalNetAdminToShop: { $sum: settlementNetExpression },
  },
};

const calculateNetFromBookings = (bookings) => {
  let adminOwesShop = 0;
  let shopOwesAdmin = 0;

  bookings.forEach((booking) => {
    const net = bookingNetAdminToShop(booking);
    if (net >= 0) {
      adminOwesShop += net;
    } else {
      shopOwesAdmin += -net;
    }
  });

  const net = roundMoney(adminOwesShop - shopOwesAdmin);
  return {
    net,
    adminOwesShop: roundMoney(adminOwesShop),
    shopOwesAdmin: roundMoney(shopOwesAdmin),
  };
};

const claimableBookingFilter = (bookingId) => ({
  _id: bookingId,
  status: "completed",
  $and: [
    {
      $or: [
        { settlementStatus: "PENDING" },
        { settlementStatus: { $exists: false } },
      ],
    },
    {
      $or: [{ settlementId: { $exists: false } }, { settlementId: null }],
    },
  ],
});

const claimBookingsForSettlement = async (bookingIds, session) => {
  const claimed = [];

  for (const bookingId of bookingIds) {
    const booking = await Booking.findOneAndUpdate(
      claimableBookingFilter(bookingId),
      { $set: { settlementStatus: "SETTLING" } },
      { session, returnDocument: "after" },
    );

    if (booking) claimed.push(booking);
  }

  return claimed;
};

/** Reset orphaned SETTLING rows after a crashed settlement attempt. */
const recoverStaleSettlingBookings = async (staleMs = SETTLING_STALE_MS) => {
  const cutoff = new Date(Date.now() - staleMs);
  const result = await Booking.updateMany(
    {
      settlementStatus: "SETTLING",
      settlementId: { $exists: false },
      updatedAt: { $lte: cutoff },
    },
    { $set: { settlementStatus: "PENDING" } },
  );

  const recovered = result.modifiedCount || 0;
  if (recovered > 0) {
    logWarn(`Recovered ${recovered} stale SETTLING booking(s)`);
  }
  return recovered;
};

class SettlementRaceError extends Error {
  constructor(message = "No bookings available for settlement.") {
    super(message);
    this.name = "SettlementRaceError";
  }
}

const createSettlementFromBookings = async ({
  shopId,
  bookings,
  adminId = null,
  settlementRecordStatus = null,
  notes = null,
  session,
}) => {
  if (bookings.length === 0) {
    throw new SettlementRaceError();
  }

  const { net } = calculateNetFromBookings(bookings);
  const type = net >= 0 ? "PAYOUT" : "COLLECTION";
  const amount = Math.abs(net);
  const dates = bookings.map((booking) => new Date(booking.date));
  const status =
    settlementRecordStatus ||
    (type === "PAYOUT" ? "PENDING_PAYOUT" : "PENDING_COLLECTION");

  const [settlement] = await Settlement.create(
    [
      {
        shopId,
        adminId,
        type,
        amount,
        status,
        bookings: bookings.map((booking) => booking._id),
        dateRange: {
          start: new Date(Math.min(...dates)),
          end: new Date(Math.max(...dates)),
        },
        notes:
          notes || `Settlement for ${bookings.length} booking(s).`,
      },
    ],
    { session },
  );

  const finalizeResult = await Booking.updateMany(
    {
      _id: { $in: bookings.map((booking) => booking._id) },
      settlementStatus: "SETTLING",
    },
    {
      $set: {
        settlementStatus: "SETTLED",
        settlementId: settlement._id,
      },
    },
    { session },
  );

  if (finalizeResult.modifiedCount !== bookings.length) {
    throw new SettlementRaceError(
      "Settlement claim lost while finalizing bookings.",
    );
  }

  return settlement;
};

const settleShopBookings = async ({
  shopId,
  bookingIds = null,
  cutoffDateStr = null,
  adminId = null,
  settlementRecordStatus = null,
  notes = null,
  session,
}) => {
  const query = pendingSettlementMatch(cutoffDateStr);
  query.shopId = shopId;

  if (bookingIds?.length) {
    query._id = { $in: bookingIds };
  }

  const pendingBookings = await Booking.find(query).session(session);
  const claimed = await claimBookingsForSettlement(
    pendingBookings.map((booking) => booking._id),
    session,
  );

  if (claimed.length === 0) return null;

  return createSettlementFromBookings({
    shopId,
    bookings: claimed,
    adminId,
    settlementRecordStatus,
    notes,
    session,
  });
};

const acquireSettlementJobLock = async () =>
  acquireJobLock(SETTLEMENT_JOB_LOCK_KEY, 45 * 60 * 1000);

const releaseSettlementJobLock = async (owner) =>
  releaseJobLock(SETTLEMENT_JOB_LOCK_KEY, owner);

module.exports = {
  SettlementRaceError,
  pendingSettlementMatch,
  settlementGroupStage,
  settlementNetExpression,
  calculateNetFromBookings,
  bookingNetAdminToShop,
  claimBookingsForSettlement,
  createSettlementFromBookings,
  settleShopBookings,
  recoverStaleSettlingBookings,
  acquireSettlementJobLock,
  releaseSettlementJobLock,
};
