// routes/billing.js - Pro upgrade: the user pays by bKash, Nagad, bank or another method an admin set up,
// then reports the transaction ID here. An admin checks it and approves it in /admin.
const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const User = require('../models/User');
const Payment = require('../models/Payment');
const {
    TYPE_NAMES, isWallet, publicMethod, enabledMethods, getBillingConfig, normalizeWalletNumber,
} = require('../config/billing');
const { FREE_KEY, getPlans, publicPlan } = require('../config/plans');

const formatPayment = (p) => ({
    id: p._id,
    amount: p.amount,
    method: p.method,
    methodId: p.methodId,
    methodLabel: p.methodLabel || TYPE_NAMES[p.method] || 'bKash',
    plan: p.plan,
    planName: p.planName || null,
    senderNumber: p.senderNumber,
    trxId: p.trxId,
    status: p.status,
    rejectReason: p.rejectReason,
    grantedUntil: p.grantedUntil,
    createdAt: p.createdAt,
    reviewedAt: p.reviewedAt,
});

/** Plans a customer can buy now: turned on and not the free one */
const buyablePlans = async () => (await getPlans()).filter((p) => p.enabled && p.key !== FREE_KEY && p.priceBdt > 0);

/**
 * GET /api/billing/config  (public: the home page shows the plans)
 * plans: every plan to show (Free first); methods: the ways to pay. enabled is false while no
 * payment method is turned on or no paid plan is for sale.
 * priceBdt and days are the first paid plan's, for older pages.
 */
router.get('/config', async (req, res) => {
    const c = await getBillingConfig();
    const methods = enabledMethods(c).map(publicMethod);
    const all = await getPlans();
    const plans = all.filter((p) => p.key === FREE_KEY || p.enabled).map(publicPlan);
    const paid = (await buyablePlans())[0];
    res.json({
        plans,
        priceBdt: paid ? paid.priceBdt : c.proYearlyPriceBdt,
        days: paid ? paid.durationDays : c.proDays,
        enabled: methods.length > 0 && Boolean(paid),
        methods,
    });
});

// Everything below needs a signed-in user
router.use(verifyToken);

/**
 * GET /api/billing/payments
 * The current user's payment reports, newest first.
 */
router.get('/payments', async (req, res) => {
    try {
        const user = await User.findOne({ firebaseUid: req.user.uid });
        if (!user) return res.status(404).json({ error: 'User not found' });
        const payments = await Payment.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20);
        res.json({ payments: payments.map(formatPayment) });
    } catch (error) {
        console.error('Error fetching payments:', error);
        res.status(500).json({ error: 'Failed to load payments' });
    }
});

/**
 * Check what the customer typed for this method.
 * @returns {{ senderNumber: string, trxId: string } | { field: string, message: string }}
 */
const checkPaymentInput = (method, body) => {
    const sender = String(body.senderNumber ?? '').trim();
    const trx = String(body.trxId ?? '').trim().toUpperCase();
    if (isWallet(method.type)) {
        const number = normalizeWalletNumber(sender, method.type);
        if (!number) return { field: 'senderNumber', message: `Enter the ${method.name} number you paid from, like 01712345678` };
        const id = trx.replace(/\s/g, '');
        if (!/^[A-Z0-9]{6,20}$/.test(id)) {
            return { field: 'trxId', message: `Enter the Transaction ID from the ${method.name} message (6–20 letters and numbers)` };
        }
        return { senderNumber: number, trxId: id };
    }
    const from = sender.replace(/\s+/g, ' ');
    if (from.length < 2 || from.length > 80) {
        return { field: 'senderNumber', message: 'Enter the account name or number you paid from' };
    }
    const id = trx.replace(/\s+/g, ' ');
    if (!/^[A-Z0-9][A-Z0-9 ./#-]{2,39}$/.test(id)) {
        return { field: 'trxId', message: 'Enter the transaction or reference number (3–40 letters and numbers)' };
    }
    return { senderNumber: from, trxId: id };
};

/**
 * POST /api/billing/payments
 * Report a payment: { methodId, senderNumber, trxId }
 */
router.post('/payments', async (req, res) => {
    try {
        const config = await getBillingConfig();
        const methods = enabledMethods(config);
        const forSale = await buyablePlans();
        if (methods.length === 0 || forSale.length === 0) {
            return res.status(503).json({ error: 'Payments are not open yet. Please contact support.' });
        }
        // Older pages didn't send a plan: that was always Pro
        const plan = req.body.planKey ? forSale.find((p) => p.key === String(req.body.planKey)) : forSale[0];
        if (!plan) {
            return res.status(400).json({ error: 'This plan isn’t available any more. Refresh the page and choose another.' });
        }
        // Older pages didn't send a method: that was always the one bKash number
        const method = req.body.methodId
            ? methods.find((m) => m.id === String(req.body.methodId))
            : methods.find((m) => m.type === 'bkash') || methods[0];
        if (!method) {
            return res.status(400).json({ error: 'This payment method isn’t available any more. Refresh the page and choose another.' });
        }

        const input = checkPaymentInput(method, req.body);
        if (input.message) {
            return res.status(400).json({ error: 'Validation Error', details: [{ field: input.field, message: input.message }] });
        }

        const user = await User.findOne({ firebaseUid: req.user.uid });
        if (!user) return res.status(404).json({ error: 'User not found' });

        const pending = await Payment.findOne({ userId: user._id, status: 'pending' });
        if (pending) {
            return res.status(409).json({ error: 'You already have a payment waiting to be checked. We’ll confirm it soon.' });
        }

        const payment = await Payment.create({
            userId: user._id,
            amount: plan.priceBdt,
            plan: plan.key,
            planName: plan.name,
            days: plan.durationDays,
            method: method.type,
            methodId: method.id,
            methodLabel: method.name,
            senderNumber: input.senderNumber,
            trxId: input.trxId,
        });

        res.status(201).json({ message: 'Payment submitted', payment: formatPayment(payment) });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'This transaction ID has already been submitted.' });
        }
        console.error('Error submitting payment:', error);
        res.status(500).json({ error: 'Failed to submit payment' });
    }
});

module.exports = router;
