const crypto = require("crypto");
const JobLock = require("../models/JobLock");
const { error: logError } = require("./logger");

/**
 * Cross-process lease. Safe for multi-instance cron (PM2 / multiple App Platform dynos).
 * Returns an owner token on success, or null if another worker holds a live lock.
 */
const acquireJobLock = async (key, ttlMs = 10 * 60 * 1000) => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  const owner = `${process.pid}-${crypto.randomBytes(6).toString("hex")}`;

  try {
    await JobLock.create({ _id: key, owner, expiresAt });
    return owner;
  } catch (err) {
    if (err?.code !== 11000) {
      logError("job lock create failed", { key, err });
      throw err;
    }
  }

  const reclaimed = await JobLock.findOneAndUpdate(
    { _id: key, expiresAt: { $lte: now } },
    { $set: { owner, expiresAt } },
    { returnDocument: "after" },
  );

  return reclaimed ? owner : null;
};

const releaseJobLock = async (key, owner) => {
  if (!owner) return;
  await JobLock.deleteOne({ _id: key, owner });
};

module.exports = {
  acquireJobLock,
  releaseJobLock,
};
