const cron = require("node-cron");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const { startOfWeek, format } = require("date-fns");
const {
  pendingSettlementMatch,
  settleShopBookings,
  recoverStaleSettlingBookings,
  acquireSettlementJobLock,
  releaseSettlementJobLock,
} = require("../services/settlementService");
const { error: logError, info: logInfo } = require("../utils/logger");

/**
 * Daily reconciliation of completed bookings into per-shop settlements.
 * Each shop settles in its own transaction so one failure does not roll back others.
 */
const runSettlementJob = async (manualAdminId = null) => {
  const lockOwner = await acquireSettlementJobLock();
  if (!lockOwner) {
    logInfo("Settlement job already running elsewhere. Skipping.");
    return { message: "Settlement job already running.", count: 0 };
  }

  logInfo("Starting settlement job");
  let settlementCount = 0;
  const errors = [];

  try {
    await recoverStaleSettlingBookings();

    const currentWeekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    const cutoffDateStr = format(currentWeekStart, "yyyy-MM-dd");

    const shopIds = await Booking.distinct(
      "shopId",
      pendingSettlementMatch(cutoffDateStr),
    );

    if (shopIds.length === 0) {
      logInfo("No pending bookings found for settlement.");
      return { message: "No pending bookings found.", count: 0 };
    }

    for (const shopId of shopIds) {
      const session = await mongoose.startSession();
      try {
        session.startTransaction();
        const settlement = await settleShopBookings({
          shopId,
          cutoffDateStr,
          adminId: manualAdminId,
          notes: "Auto-generated settlement via scheduled job.",
          session,
        });
        await session.commitTransaction();
        if (settlement) settlementCount += 1;
      } catch (err) {
        if (session.inTransaction()) await session.abortTransaction();
        logError("Settlement failed for shop", { shopId, err });
        errors.push({ shopId: String(shopId), message: err.message });
      } finally {
        session.endSession();
      }
    }

    logInfo(`Settlement job complete: ${settlementCount} shop(s)`);
    return {
      message: "Settlement job complete.",
      count: settlementCount,
      errors: errors.length ? errors : undefined,
    };
  } finally {
    await releaseSettlementJobLock(lockOwner);
  }
};

const initializeCron = () => {
  cron.schedule("0 0 * * *", async () => {
    try {
      await runSettlementJob();
    } catch (error) {
      logError("Scheduled settlement job failed", { err: error });
    }
  });
};

module.exports = {
  runSettlementJob,
  initializeCron,
};
