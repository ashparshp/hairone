const mongoose = require("mongoose");

const settlementSchema = new mongoose.Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
    },
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    type: {
      type: String,
      enum: ["PAYOUT", "COLLECTION"],
      required: true,
    },

    amount: { type: Number, required: true },

    status: {
      type: String,
      enum: [
        "GENERATED",
        "PENDING_PAYOUT",
        "PENDING_COLLECTION",
        "PAYMENT_SUBMITTED",
        "COMPLETED",
        "FAILED",
      ],
      default: "GENERATED",
    },

    bookings: [{ type: mongoose.Schema.Types.ObjectId, ref: "Booking" }],

    dateRange: {
      start: Date,
      end: Date,
    },

    generatedAt: { type: Date, default: Date.now },

    /** Shop-submitted transfer reference (collections) */
    paymentReference: String,
    paymentSubmittedAt: Date,
    paymentSubmittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    /** Admin completion proof */
    transactionId: String,
    paymentProof: String,
    completedAt: Date,
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    notes: String,
  },
  { timestamps: true },
);

settlementSchema.index({ shopId: 1, createdAt: -1 });

module.exports = mongoose.model("Settlement", settlementSchema);
