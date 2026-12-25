const crypto = require("crypto");
const Booking = require("../models/Booking");
const Barber = require("../models/Barber");
const Shop = require("../models/Shop");
const User = require("../models/User");
const SystemConfig = require("../models/SystemConfig");
const mongoose = require("mongoose");
const {
  addMinutes,
  parse,
  format,
  subDays,
} = require("date-fns");
const {
  getISTTime,
  buildBookingWindowUTC,
  daysBetweenDateStrings,
  getMonthBoundsFromDateStr,
} = require("../utils/dateUtils");
const {
  timeToMinutes,
  getBarberScheduleForDate,
  buildOccupiedSlotKeys,
} = require("../utils/scheduleUtils");
const {
  WalletServiceError,
  resolveWalletCredit,
  debitWallet,
} = require("./walletService");

const roundMoney = (amount) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

const buildCashBookingCountQuery = (userId, monthStart, monthEnd) => ({
  userId,
  $or: [{ paymentMethod: "cash" }, { paymentMethod: "CASH" }],
  status: { $nin: ["cancelled", "no-show", "missed"] },
  date: { $gte: monthStart, $lte: monthEnd },
});

const matchComboByName = (shop, rawName) => {
  for (const combo of shop.combos || []) {
    if (combo.isAvailable === false) continue;
    if (rawName === combo.name || rawName.startsWith(`${combo.name} (`)) {
      return combo;
    }
  }
  return null;
};

const resolveBookingServices = (shop, serviceNames) => {
  if (!Array.isArray(serviceNames) || serviceNames.length === 0) {
    return { error: "At least one service is required." };
  }

  let totalPrice = 0;
  let totalDuration = 0;
  const resolved = [];

  for (const rawName of serviceNames) {
    const combo = matchComboByName(shop, rawName);
    if (combo) {
      totalPrice += combo.price;
      totalDuration += combo.duration;
      resolved.push(rawName);
      continue;
    }

    const service = (shop.services || []).find(
      (s) => s.name === rawName && s.isAvailable !== false,
    );
    if (service) {
      totalPrice += service.price;
      totalDuration += service.duration;
      resolved.push(rawName);
      continue;
    }

    return { error: `Invalid or unavailable service: ${rawName}` };
  }

  return {
    serviceNames: resolved,
    totalPrice: roundMoney(totalPrice),
    totalDuration,
  };
};

const isAdmin = (user) => user && user.role === "admin";

const { userOwnsShop } = require("../utils/shopUtils");

const isOwnerOfShop = (user, shopId) => userOwnsShop(user, shopId);

const generateUniqueBookingKey = async (session) => {
  for (let attempt = 0; attempt < 20; attempt++) {
    const key = crypto.randomInt(100000, 1000000).toString();
    const exists = await Booking.exists({ bookingKey: key }).session(session);
    if (!exists) return key;
  }
  throw new Error("Failed to generate unique booking key");
};

const checkAvailability = async (
  barber,
  date,
  startStr,
  duration,
  bufferTime = 0,
  session = null,
) => {
  const start = timeToMinutes(startStr);
  const end = start + duration + bufferTime;

  const scheduleToday = getBarberScheduleForDate(barber, date);
  let fitsToday = false;

  if (scheduleToday.isOpen) {
    if (start >= scheduleToday.start && end <= scheduleToday.end) {
      let inBreak = false;
      if (scheduleToday.breaks) {
        for (const br of scheduleToday.breaks) {
          if (start < br.end && end > br.start) {
            inBreak = true;
            break;
          }
        }
      }
      if (!inBreak) fitsToday = true;
    }
  }

  let fitsYesterday = false;
  if (!fitsToday) {
    const prevDateObj = subDays(new Date(date), 1);
    const prevDate = format(prevDateObj, "yyyy-MM-dd");
    const scheduleYesterday = getBarberScheduleForDate(barber, prevDate);

    if (scheduleYesterday.isOpen && scheduleYesterday.end > 1440) {
      const startY = start + 1440;
      const endY = end + 1440;

      if (startY >= scheduleYesterday.start && endY <= scheduleYesterday.end) {
        let inBreak = false;
        if (scheduleYesterday.breaks) {
          for (const br of scheduleYesterday.breaks) {
            if (startY < br.end && endY > br.start) {
              inBreak = true;
              break;
            }
          }
        }
        if (!inBreak) fitsYesterday = true;
      }
    }
  }

  if (!fitsToday && !fitsYesterday) return false;

  // Same overnight semantics as create — discrete keys, not minute-of-day ranges.
  const endTime = format(
    addMinutes(parse(startStr, "HH:mm", new Date()), duration),
    "HH:mm",
  );
  const proposedKeys = buildOccupiedSlotKeys(
    date,
    startStr,
    endTime,
    bufferTime,
  );
  if (proposedKeys.length === 0) return false;

  let conflictQ = Booking.find({
    barberId: barber._id,
    activeBooking: true,
    occupiedSlotKeys: { $in: proposedKeys },
  }).limit(1);
  if (session) conflictQ = conflictQ.session(session);
  const conflict = await conflictQ;
  return conflict.length === 0;
};

class BookingServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * paidLate: the customer already paid for this time, so the rules about how
 * early a booking may be made do not apply any more. The time must still be ahead.
 */
const prepareBooking = async (user, body, { paidLate = false } = {}) => {
  const {
    userId: requestedUserId,
    shopId,
    barberId,
    serviceNames,
    totalDuration,
    totalPrice,
    date,
    startTime,
    paymentMethod,
    type,
    notes,
    bookingMode,
    applyWalletCredit,
    walletCreditToUse,
  } = body;

  if (!startTime || !date) {
    throw new BookingServiceError(400, "Missing required booking details.");
  }

  const shop = await Shop.findById(shopId);
  if (!shop) throw new BookingServiceError(404, "Shop not found");
  if (shop.isDisabled) {
    throw new BookingServiceError(
      403,
      "This shop is currently unavailable for booking.",
    );
  }

  const isSpecialType = type === "walk-in" || type === "blocked";
  const mode = bookingMode || "schedule";

  if (!paidLate && shop.blockCustomBookings && !isSpecialType && mode !== "earliest") {
    throw new BookingServiceError(
      403,
      "This shop only accepts earliest-available bookings.",
    );
  }

  const requesterId = user && user._id ? user._id.toString() : null;

  if (!paidLate && !isSpecialType && requesterId) {
    const bookingUser = await User.findById(requesterId);
    if (bookingUser?.isFlagged) {
      throw new BookingServiceError(
        403,
        "Your account is restricted from making new bookings.",
      );
    }
  }

  let resolvedServiceNames = serviceNames;
  let durationInt;
  let serverPrice;

  if (isSpecialType) {
    durationInt = parseInt(totalDuration, 10);
    serverPrice = parseFloat(totalPrice);
    if (isNaN(serverPrice) || serverPrice < 0) {
      throw new BookingServiceError(400, "Invalid total price.");
    }
  } else {
    const resolved = resolveBookingServices(shop, serviceNames);
    if (resolved.error) {
      throw new BookingServiceError(400, resolved.error);
    }
    resolvedServiceNames = resolved.serviceNames;
    durationInt = resolved.totalDuration;
    serverPrice = resolved.totalPrice;
  }

  if (
    !Number.isInteger(durationInt) ||
    durationInt <= 0 ||
    durationInt > 8 * 60
  ) {
    throw new BookingServiceError(400, "Invalid total duration.");
  }

  const bufferTime = shop.bufferTime || 0;
  const minNotice = shop.minBookingNotice || 0;
  const maxNotice = shop.maxBookingNotice || 30;
  const autoApprove = shop.autoApproveBookings !== false;
  const { date: istDate, minutes: istMinutes } = getISTTime();

  if (isSpecialType && !isAdmin(user) && !isOwnerOfShop(user, shop._id)) {
    throw new BookingServiceError(
      403,
      "Not authorized to create this booking type.",
    );
  }

  const resolvedUserId = isSpecialType
    ? isAdmin(user) && requestedUserId
      ? requestedUserId
      : undefined
    : requesterId;

  if (
    !isSpecialType &&
    requestedUserId &&
    requestedUserId.toString() !== requesterId &&
    !isAdmin(user)
  ) {
    throw new BookingServiceError(
      403,
      "Cannot create booking for another user.",
    );
  }

  if (!isSpecialType && !paidLate) {
    const daysDiff = daysBetweenDateStrings(date, istDate);
    if (daysDiff > maxNotice) {
      throw new BookingServiceError(
        400,
        `Cannot book more than ${maxNotice} days in advance.`,
      );
    }

    const bookingStartMinutes = timeToMinutes(startTime);
    if (date < istDate) {
      throw new BookingServiceError(400, "Cannot book for a past date.");
    }
    if (date === istDate) {
      const GRACE_PERIOD = 2;
      if (bookingStartMinutes < istMinutes - GRACE_PERIOD) {
        throw new BookingServiceError(400, "Cannot book for a past time.");
      }
      if (bookingStartMinutes < istMinutes + minNotice - GRACE_PERIOD) {
        throw new BookingServiceError(
          400,
          `Must book at least ${minNotice} minutes in advance.`,
        );
      }
    }
  }

  const startObj = parse(startTime, "HH:mm", new Date());
  const endObj = addMinutes(startObj, durationInt);
  const endTime = format(endObj, "HH:mm");
  const { startAt, endAt } = buildBookingWindowUTC(date, startTime, endTime);
  if (paidLate && startAt <= new Date()) {
    throw new BookingServiceError(400, "This time has passed.");
  }

  let status = "upcoming";
  if (type === "blocked") {
    status = "blocked";
  } else if (!autoApprove && type !== "walk-in") {
    status = "pending";
  }

  if (!resolvedUserId && type !== "blocked" && type !== "walk-in") {
    throw new BookingServiceError(
      400,
      "User ID required for online bookings.",
    );
  }

  const config = await SystemConfig.findOne({ key: "global" });
  const normalizedPayment = (paymentMethod || "cash").toUpperCase();
  const isCash =
    normalizedPayment === "CASH" || normalizedPayment === "PAY_AT_VENUE";
  const isOnline =
    normalizedPayment === "ONLINE" || normalizedPayment === "UPI";

  if (!isCash && !isOnline) {
    throw new BookingServiceError(400, "Invalid payment method.");
  }

  if (resolvedUserId && isCash) {
    const maxCash =
      config && config.maxCashBookingsPerMonth
        ? config.maxCashBookingsPerMonth
        : 5;
    const { monthStart, monthEnd } = getMonthBoundsFromDateStr(date);
    const cashCount = await Booking.countDocuments(
      buildCashBookingCountQuery(resolvedUserId, monthStart, monthEnd),
    );
    if (cashCount >= maxCash) {
      throw new BookingServiceError(
        400,
        `You have reached the limit of ${maxCash} cash bookings per month. Please pay online.`,
      );
    }
  }

  const adminRate =
    config && typeof config.adminCommissionRate === "number"
      ? config.adminCommissionRate
      : 10;
  const configuredDiscountRate =
    config && typeof config.userDiscountRate === "number"
      ? config.userDiscountRate
      : 0;
  // Discount is funded from admin commission — never exceed commission share.
  const discountRate = Math.min(
    Math.max(configuredDiscountRate, 0),
    Math.max(adminRate, 0),
  );

  const originalPrice = serverPrice;
  const discountAmount = roundMoney(originalPrice * (discountRate / 100));
  const finalPrice = roundMoney(originalPrice - discountAmount);

  let walletCreditApplied = 0;
  let amountDue = finalPrice;
  if (resolvedUserId && !isSpecialType) {
    try {
      const wallet = await resolveWalletCredit(resolvedUserId, finalPrice, {
        applyWalletCredit: Boolean(applyWalletCredit),
        walletCreditToUse:
          walletCreditToUse !== undefined && walletCreditToUse !== null
            ? Number(walletCreditToUse)
            : undefined,
      });
      walletCreditApplied = wallet.walletCreditApplied;
      amountDue = wallet.amountDue;
    } catch (error) {
      if (error instanceof WalletServiceError) {
        throw new BookingServiceError(error.status, error.message);
      }
      throw error;
    }
  }

  const adminCommission = roundMoney(originalPrice * (adminRate / 100));
  const adminNetRevenue = roundMoney(
    Math.max(0, adminCommission - discountAmount),
  );
  const barberNetRevenue = roundMoney(originalPrice - adminCommission);
  const collectedBy = isOnline ? "ADMIN" : "BARBER";

  return {
    shop,
    shopId,
    barberId,
    resolvedServiceNames,
    durationInt,
    bufferTime,
    date,
    startTime,
    endTime,
    startAt,
    endAt,
    status,
    type: type || "online",
    notes,
    resolvedUserId,
    paymentMethod: isOnline ? "ONLINE" : "CASH",
    pricing: {
      originalPrice,
      discountAmount,
      finalPrice,
      walletCreditApplied,
      amountDue,
      adminCommission,
      adminNetRevenue,
      barberNetRevenue,
      collectedBy,
    },
  };
};

const createBookingFromPrepared = async (prepared, paymentMeta = {}) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    let assignedBarberId = prepared.barberId;

    if (!prepared.barberId || prepared.barberId === "any") {
      const allBarbers = await Barber.find({
        shopId: prepared.shopId,
        isAvailable: true,
      });
      const availableBarbers = [];
      for (const barber of allBarbers) {
        if (
          await checkAvailability(
            barber,
            prepared.date,
            prepared.startTime,
            prepared.durationInt,
            prepared.bufferTime,
            session,
          )
        ) {
          availableBarbers.push(barber);
        }
      }

      if (availableBarbers.length === 0) {
        throw new BookingServiceError(409, "Slot no longer available.");
      }

      const randomIndex = Math.floor(Math.random() * availableBarbers.length);
      assignedBarberId = availableBarbers[randomIndex]._id;
    } else {
      const barber = await Barber.findById(prepared.barberId).session(session);
      if (!barber) {
        throw new BookingServiceError(404, "Barber not found");
      }
      if (barber.shopId.toString() !== prepared.shop._id.toString()) {
        throw new BookingServiceError(
          400,
          "Selected barber does not belong to this shop.",
        );
      }
      if (
        !(await checkAvailability(
          barber,
          prepared.date,
          prepared.startTime,
          prepared.durationInt,
          prepared.bufferTime,
          session,
        ))
      ) {
        throw new BookingServiceError(409, "Barber unavailable.");
      }
    }

    const finalBarber = await Barber.findById(assignedBarberId).session(session);
    if (
      !finalBarber ||
      !(await checkAvailability(
        finalBarber,
        prepared.date,
        prepared.startTime,
        prepared.durationInt,
        prepared.bufferTime,
        session,
      ))
    ) {
      throw new BookingServiceError(409, "Slot no longer available.");
    }

    const bookingData = {
      userId: prepared.resolvedUserId,
      shopId: prepared.shopId,
      barberId: assignedBarberId,
      serviceNames: prepared.resolvedServiceNames,
      totalPrice: prepared.pricing.finalPrice,
      originalPrice: prepared.pricing.originalPrice,
      discountAmount: prepared.pricing.discountAmount,
      finalPrice: prepared.pricing.finalPrice,
      walletCreditApplied: prepared.pricing.walletCreditApplied || 0,
      amountDue: prepared.pricing.amountDue ?? prepared.pricing.finalPrice,
      adminCommission: prepared.pricing.adminCommission,
      adminNetRevenue: prepared.pricing.adminNetRevenue,
      barberNetRevenue: prepared.pricing.barberNetRevenue,
      amountCollectedBy: prepared.pricing.collectedBy,
      settlementStatus: "PENDING",
      activeBooking: true,
      startAt: prepared.startAt,
      endAt: prepared.endAt,
      totalDuration: prepared.durationInt,
      date: prepared.date,
      startTime: prepared.startTime,
      endTime: prepared.endTime,
      paymentMethod: prepared.paymentMethod,
      status: prepared.status,
      type: prepared.type,
      notes: prepared.notes,
      occupiedSlotKeys: buildOccupiedSlotKeys(
        prepared.date,
        prepared.startTime,
        prepared.endTime,
        prepared.bufferTime,
      ),
      bookingKey: await generateUniqueBookingKey(session),
      paymentOrderId: paymentMeta.paymentOrderId,
      razorpayOrderId: paymentMeta.razorpayOrderId,
      razorpayPaymentId: paymentMeta.razorpayPaymentId,
    };

    const [booking] = await Booking.create([bookingData], { session });

    // Re-check cash monthly cap inside the txn (TOCTOU vs prepareBooking).
    if (prepared.paymentMethod === "CASH" && prepared.resolvedUserId) {
      const config = await SystemConfig.findOne({ key: "global" }).session(
        session,
      );
      const maxCash =
        config && config.maxCashBookingsPerMonth
          ? config.maxCashBookingsPerMonth
          : 5;
      const { monthStart, monthEnd } = getMonthBoundsFromDateStr(prepared.date);
      const cashCount = await Booking.countDocuments(
        buildCashBookingCountQuery(
          prepared.resolvedUserId,
          monthStart,
          monthEnd,
        ),
      ).session(session);
      if (cashCount > maxCash) {
        throw new BookingServiceError(
          400,
          `You have reached the limit of ${maxCash} cash bookings per month. Please pay online.`,
        );
      }
    }

    if (prepared.pricing.walletCreditApplied > 0) {
      await debitWallet(
        prepared.resolvedUserId,
        prepared.pricing.walletCreditApplied,
        {
          reason: "booking_payment",
          referenceType: "booking",
          referenceId: booking._id,
          note: "Applied at booking confirmation",
        },
        session,
      );
    }

    await session.commitTransaction();
    return booking;
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    if (error?.code === 11000) {
      throw new BookingServiceError(409, "Slot no longer available.");
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const createBookingForUser = async (user, body, paymentMeta = {}) => {
  const prepared = await prepareBooking(user, body);
  return createBookingFromPrepared(prepared, paymentMeta);
};

const pickBarberForPrepared = async (prepared, session) => {
  let assignedBarberId = prepared.barberId;

  if (!prepared.barberId || prepared.barberId === "any") {
    const allBarbers = await Barber.find({
      shopId: prepared.shopId,
      isAvailable: true,
    }).session(session);
    const availableBarbers = [];
    for (const barber of allBarbers) {
      if (
        await checkAvailability(
          barber,
          prepared.date,
          prepared.startTime,
          prepared.durationInt,
          prepared.bufferTime,
          session,
        )
      ) {
        availableBarbers.push(barber);
      }
    }
    if (availableBarbers.length === 0) {
      throw new BookingServiceError(409, "Slot no longer available.");
    }
    assignedBarberId =
      availableBarbers[Math.floor(Math.random() * availableBarbers.length)]._id;
  } else {
    const barber = await Barber.findById(prepared.barberId).session(session);
    if (!barber) throw new BookingServiceError(404, "Barber not found");
    if (barber.shopId.toString() !== prepared.shop._id.toString()) {
      throw new BookingServiceError(
        400,
        "Selected barber does not belong to this shop.",
      );
    }
    if (
      !(await checkAvailability(
        barber,
        prepared.date,
        prepared.startTime,
        prepared.durationInt,
        prepared.bufferTime,
        session,
      ))
    ) {
      throw new BookingServiceError(409, "Barber unavailable.");
    }
    assignedBarberId = barber._id;
  }

  return assignedBarberId;
};

/** A released hold must not keep its order from being booked again. */
const forgetReleasedHold = async (paymentOrderId) => {
  await Booking.updateMany(
    { paymentOrderId, status: "cancelled", activeBooking: false },
    { $unset: { paymentOrderId: 1 } },
  );
};

/** Soft-lock the slot for the duration of Razorpay checkout. */
const createCheckoutHold = async (prepared, paymentOrderId) => {
  const existing = await Booking.findOne({
    paymentOrderId,
    status: "blocked",
    type: "blocked",
    activeBooking: true,
  });
  if (existing) return existing;
  await forgetReleasedHold(paymentOrderId);

  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const assignedBarberId = await pickBarberForPrepared(prepared, session);
    const occupiedSlotKeys = buildOccupiedSlotKeys(
      prepared.date,
      prepared.startTime,
      prepared.endTime,
      prepared.bufferTime,
    );
    if (occupiedSlotKeys.length === 0) {
      throw new BookingServiceError(400, "Invalid slot window.");
    }

    const [hold] = await Booking.create(
      [
        {
          userId: prepared.resolvedUserId,
          shopId: prepared.shopId,
          barberId: assignedBarberId,
          serviceNames: prepared.resolvedServiceNames,
          totalPrice: prepared.pricing.finalPrice,
          originalPrice: prepared.pricing.originalPrice,
          discountAmount: prepared.pricing.discountAmount,
          finalPrice: prepared.pricing.finalPrice,
          walletCreditApplied: prepared.pricing.walletCreditApplied || 0,
          amountDue: prepared.pricing.amountDue ?? prepared.pricing.finalPrice,
          adminCommission: prepared.pricing.adminCommission,
          adminNetRevenue: prepared.pricing.adminNetRevenue,
          barberNetRevenue: prepared.pricing.barberNetRevenue,
          amountCollectedBy: prepared.pricing.collectedBy,
          settlementStatus: "PENDING",
          activeBooking: true,
          startAt: prepared.startAt,
          endAt: prepared.endAt,
          totalDuration: prepared.durationInt,
          date: prepared.date,
          startTime: prepared.startTime,
          endTime: prepared.endTime,
          paymentMethod: "ONLINE",
          status: "blocked",
          type: "blocked",
          notes: `checkout-hold:${paymentOrderId}`,
          occupiedSlotKeys,
          paymentOrderId,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    return hold;
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    if (error?.code === 11000) {
      const raced = await Booking.findOne({
        paymentOrderId,
        status: "blocked",
        type: "blocked",
      });
      if (raced) return raced;
      throw new BookingServiceError(409, "Slot no longer available.");
    }
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Turn a checkout hold into a real booking after payment capture. The time and
 * price were agreed when the hold was made, so they are not checked again.
 * Returns null when there is no hold any more.
 */
const confirmCheckoutHold = async (paymentOrderId, paymentMeta = {}) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const hold = await Booking.findOne({
      paymentOrderId,
      status: "blocked",
      type: "blocked",
      activeBooking: true,
    }).session(session);

    if (!hold) {
      await session.abortTransaction();
      return null;
    }

    const shop = await Shop.findById(hold.shopId).session(session);
    if (!shop || shop.isDisabled) {
      throw new BookingServiceError(403, "This shop is currently unavailable.");
    }
    if (hold.endAt && hold.endAt <= new Date()) {
      throw new BookingServiceError(400, "This time has passed.");
    }

    hold.status = shop.autoApproveBookings === false ? "pending" : "upcoming";
    hold.type = "online";
    hold.notes = paymentMeta.notes || undefined;
    hold.bookingKey = await generateUniqueBookingKey(session);
    hold.razorpayOrderId = paymentMeta.razorpayOrderId;
    hold.razorpayPaymentId = paymentMeta.razorpayPaymentId;
    await hold.save({ session });

    if ((hold.walletCreditApplied || 0) > 0) {
      await debitWallet(
        hold.userId,
        hold.walletCreditApplied,
        {
          reason: "booking_payment",
          referenceType: "booking",
          referenceId: hold._id,
          note: "Applied at booking confirmation",
        },
        session,
      );
    }

    await session.commitTransaction();
    return hold;
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

const releaseCheckoutHold = async (paymentOrderId) => {
  if (!paymentOrderId) return;
  await Booking.updateOne(
    {
      paymentOrderId,
      status: "blocked",
      type: "blocked",
    },
    {
      $set: {
        activeBooking: false,
        status: "cancelled",
        occupiedSlotKeys: [],
      },
    },
  );
};

module.exports = {
  BookingServiceError,
  prepareBooking,
  createBookingForUser,
  createBookingFromPrepared,
  createCheckoutHold,
  confirmCheckoutHold,
  releaseCheckoutHold,
  forgetReleasedHold,
};
