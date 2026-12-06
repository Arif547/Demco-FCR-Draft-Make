// models/Payment.js - a payment a user reports (bKash, Nagad, bank…), waiting for an admin to check it
const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Which way they paid: the method's type, its id in the billing settings and its name at the time
    method: { type: String, enum: ['bkash', 'nagad', 'rocket', 'upay', 'bank', 'custom'], default: 'bkash' },
    methodId: { type: String, default: null },
    methodLabel: { type: String, default: null, maxlength: 60 },
    // Which plan was bought (a Plan key), its name and how many days it gives, as the customer saw them
    plan: { type: String, default: 'yearly' },
    planName: { type: String, default: null, maxlength: 40 },
    days: { type: Number, default: null },
    // What the user was asked to pay (taka), from config at the time
    amount: { type: Number, required: true, min: 0 },
    // Where the money came from (wallet number, or account name/number for bank and custom),
    // and the transaction or reference ID
    senderNumber: { type: String, required: true, trim: true, maxlength: 80 },
    trxId: { type: String, required: true, trim: true, uppercase: true, unique: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    rejectReason: { type: String, default: null, maxlength: 200 },
    // On approval: the plan end date this payment gave
    grantedUntil: { type: Date, default: null },
}, {
    timestamps: true,
});

paymentSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Payment', paymentSchema);
