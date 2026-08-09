const cron = require("node-cron");
const { expireStalePaymentOrders } = require("../services/paymentService");
const { acquireJobLock, releaseJobLock } = require("../utils/jobLock");
const { logger } = require("../utils/logger");

const PAYMENT_ORDER_EXPIRY_LOCK_KEY = "payment-order-expiry-job";

/**
 * Expire abandoned PaymentOrders past expiresAt.
 * Runs every 5 minutes so fingerprint slots free quickly after the 15m TTL.
 */
const initializePaymentOrderExpiryJob = () => {
  cron.schedule("*/5 * * * *", async () => {
    const lockOwner = await acquireJobLock(PAYMENT_ORDER_EXPIRY_LOCK_KEY);
    if (!lockOwner) {
      logger.info("payment_order_expiry_sweeper_skipped", {
        reason: "lock_held",
      });
      return;
    }

    try {
      const result = await expireStalePaymentOrders();
      if (result.total > 0) {
        logger.info("payment_order_expiry_sweeper", result);
      } else {
        logger.debug("payment_order_expiry_sweeper", result);
      }
    } catch (error) {
      logger.error("payment_order_expiry_sweeper_failed", { err: error });
    } finally {
      await releaseJobLock(PAYMENT_ORDER_EXPIRY_LOCK_KEY, lockOwner);
    }
  });
};

module.exports = { initializePaymentOrderExpiryJob };
