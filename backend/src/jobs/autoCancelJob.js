const cron = require("node-cron");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const { getISTTime, buildBookingWindowUTC } = require("../utils/dateUtils");
const { incrementNoShowCount } = require("../utils/incidentUtils");
const { markBookingNoShow } = require("../services/bookingCancellationService");
const { acquireJobLock, releaseJobLock } = require("../utils/jobLock");
const { error: logError, info: logInfo } = require("../utils/logger");

const AUTO_CANCEL_JOB_LOCK_KEY = "auto-cancel-job";

/**
 * Marks overdue upcoming/pending bookings as no-show and credits prepaid
 * amounts to the customer wallet (same rules as manual no-show).
 */
const processMissedBooking = async (booking, istDate) => {
  let bookingEndAt = booking.endAt;
  if (!bookingEndAt && booking.date && booking.startTime && booking.endTime) {
    const { endAt } = buildBookingWindowUTC(
      booking.date,
      booking.startTime,
      booking.endTime,
    );
    bookingEndAt = endAt;
  }

  const isMissed =
    (bookingEndAt && new Date() > bookingEndAt) ||
    (!bookingEndAt && booking.date < istDate);

  if (!isMissed) return false;

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const locked = await Booking.findOne({
      _id: booking._id,
      status: { $in: ["upcoming", "pending"] },
      activeBooking: true,
    }).session(session);

    if (!locked) {
      await session.abortTransaction();
      return false;
    }

    const { alreadyNoShow } = await markBookingNoShow(locked, {
      session,
      reasonNote: "Auto-marked no-show (past end time)",
    });

    if (!alreadyNoShow && locked.userId) {
      await incrementNoShowCount(locked.userId, session);
    }

    await session.commitTransaction();
    return !alreadyNoShow;
  } catch (err) {
    if (session.inTransaction()) await session.abortTransaction();
    logError("auto no-show failed", { bookingId: booking._id, err });
    return false;
  } finally {
    session.endSession();
  }
};

const runAutoCancelJob = () => {
  cron.schedule("*/30 * * * *", async () => {
    const lockOwner = await acquireJobLock(AUTO_CANCEL_JOB_LOCK_KEY);
    if (!lockOwner) {
      logInfo("Auto-cancel job already running elsewhere. Skipping.");
      return;
    }

    try {
      const { date: istDate } = getISTTime();

      const bookings = await Booking.find({
        status: { $in: ["upcoming", "pending"] },
        date: { $lte: istDate },
      }).limit(200);

      let count = 0;
      for (const booking of bookings) {
        const marked = await processMissedBooking(booking, istDate);
        if (marked) count += 1;
      }

      if (count > 0) {
        logInfo(`Auto-missed job marked ${count} booking(s) no-show`);
      }
    } catch (error) {
      logError("Error in auto-missed booking job", { err: error });
    } finally {
      await releaseJobLock(AUTO_CANCEL_JOB_LOCK_KEY, lockOwner);
    }
  });
};

module.exports = runAutoCancelJob;
