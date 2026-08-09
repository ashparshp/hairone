const express = require('express');
const router = express.Router();
const { runSettlementJob } = require('../jobs/settlementJob');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const { protect, blockSuspendedOwner } = require('../middleware/authMiddleware');
const { resolveMyShopId, userOwnsShop } = require('../utils/shopUtils');

/**
 * =================================================================================================
 * FINANCE ROUTES
 * =================================================================================================
 *
 * Purpose:
 * Exposes the financial capabilities to the frontend.
 *
 * Security:
 * - Almost all routes require the user to be logged in (`protect`).
 * - Some routes are strictly for Admins (`verifyAdmin`).
 * - Others perform dynamic checks to ensure a Shop Owner only sees *their* own data.
 * =================================================================================================
 */

// --- Middleware: Verify Admin Access ---
const verifyAdmin = async (req, res, next) => {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ message: "Admin access required." });
    }
    next();
};

const verifyShopOrAdmin = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });
    if (req.user.role === 'admin') return next();

    // If shop owner, check if the settlement belongs to their shop
    // This logic is better placed inside the controller method
    next();
};

// --- 1. Manual Trigger (Admin Only) ---
router.post('/generate-settlements', protect, verifyAdmin, async (req, res) => {
    try {
        const result = await runSettlementJob(req.user._id);
        res.json(result);
    } catch (e) {
        res.status(500).json({ message: "Job failed", error: e.message });
    }
});

router.post('/preview-settlements', protect, verifyAdmin, require('../controllers/financeController').previewSettlementJob);

// --- 2. Get Settlements (Admin: All, Shop: Own) ---
router.get('/settlements', protect, blockSuspendedOwner, async (req, res) => {
    try {
        const query = {};

        if (req.user.role !== 'admin') {
            const shopId = resolveMyShopId(req.user.myShopId);
            if (!shopId) {
                return res.status(400).json({ message: "User is not a shop owner." });
            }
            query.shopId = shopId;
        }

        const settlements = await Settlement.find(query)
            .populate('shopId', 'name address')
            .sort({ createdAt: -1 });

        res.json(settlements);
    } catch (e) {
        res.status(500).json({ message: "Failed to fetch settlements" });
    }
});

// --- 2.5 Get Settlement Details (Populated) ---
router.get('/settlements/:id', protect, blockSuspendedOwner, async (req, res) => {
    try {
        const settlement = await Settlement.findById(req.params.id)
            .populate('shopId', 'name address')
            .populate({
                path: 'bookings',
                select: 'date startTime serviceNames finalPrice adminNetRevenue barberNetRevenue type amountCollectedBy'
            });

        if (!settlement) return res.status(404).json({ message: "Settlement not found" });

        if (req.user.role !== 'admin') {
             const settlementShopId = settlement.shopId._id || settlement.shopId;
             if (!userOwnsShop(req.user, settlementShopId)) {
                 return res.status(403).json({ message: "Unauthorized" });
             }
        }

        res.json(settlement);
    } catch (e) {
        res.status(500).json({ message: "Failed to fetch settlement details" });
    }
});

// --- 3. Shop marks collection payment submitted (manual bank transfer) ---
router.post('/settlements/:id/pay', protect, blockSuspendedOwner, async (req, res) => {
    try {
        const settlement = await Settlement.findById(req.params.id);
        if (!settlement) return res.status(404).json({ message: "Settlement not found" });

        if (req.user.role !== 'admin') {
             if (!userOwnsShop(req.user, settlement.shopId)) {
                 return res.status(403).json({ message: "Unauthorized" });
             }
        }

        if (settlement.type !== 'COLLECTION') {
            return res.status(400).json({ message: "This settlement is a payout, not a collection." });
        }

        if (settlement.status === 'COMPLETED') {
            return res.status(400).json({ message: "Settlement already completed." });
        }

        const reference = String(req.body?.reference || req.body?.transactionId || "").trim();
        if (reference.length < 4) {
            return res.status(400).json({
                message: "Provide your bank/UPI transfer reference (at least 4 characters).",
            });
        }

        settlement.paymentReference = reference.slice(0, 120);
        settlement.paymentSubmittedAt = new Date();
        settlement.paymentSubmittedBy = req.user._id;
        settlement.status = 'PAYMENT_SUBMITTED';
        await settlement.save();

        res.json({
            message: "Payment marked as submitted. Admin will confirm after verification.",
            settlement,
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: "Failed to record settlement payment" });
    }
});

// --- 4. Mark Complete (Admin Only) — requires transfer proof ---
router.post('/settlements/:id/complete', protect, verifyAdmin, async (req, res) => {
    try {
        const settlement = await Settlement.findById(req.params.id);
        if (!settlement) return res.status(404).json({ message: "Settlement not found" });

        if (settlement.status === 'COMPLETED') {
            return res.json(settlement);
        }

        const transactionId = String(req.body?.transactionId || "").trim();
        if (transactionId.length < 4) {
            return res.status(400).json({
                message: "transactionId is required to complete a settlement.",
            });
        }

        settlement.status = 'COMPLETED';
        settlement.transactionId = transactionId.slice(0, 120);
        if (req.body?.paymentProof) {
            settlement.paymentProof = String(req.body.paymentProof).slice(0, 500);
        }
        settlement.completedAt = new Date();
        settlement.completedBy = req.user._id;
        const noteLine = `Completed by ${req.user.name || 'admin'} on ${new Date().toISOString()} (txn ${transactionId})`;
        settlement.notes = settlement.notes
            ? `${settlement.notes}\n${noteLine}`
            : noteLine;

        await settlement.save();
        res.json(settlement);
    } catch (e) {
        console.error(e);
        res.status(500).json({ message: "Failed to complete settlement" });
    }
});

module.exports = router;
