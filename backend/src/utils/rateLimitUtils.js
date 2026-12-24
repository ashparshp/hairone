const RateLimit = require("../models/RateLimit");

// One atomic update, so tries sent at the same moment are all counted.
const checkRateLimit = async (key, maxAttempts, windowMs) => {
  const now = new Date();
  const running = { $gt: ["$resetAt", now] };

  const record = await RateLimit.findOneAndUpdate(
    { key },
    [
      {
        $set: {
          count: { $cond: [running, { $add: ["$count", 1] }, 1] },
          resetAt: {
            $cond: [running, "$resetAt", new Date(now.getTime() + windowMs)],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "after", updatePipeline: true },
  );

  return record.count <= maxAttempts;
};

module.exports = {
  checkRateLimit,
};
