const express = require('express');
const router = express.Router();
const Razorpay = require('razorpay');
const crypto = require('crypto');
const plans = require('../config/plans');

// Determine if we are using dummy keys
const isDummyKey = !process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID === 'rzp_test_dummykey123';

let razorpay = null;
if (!isDummyKey) {
    try {
        razorpay = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID,
            key_secret: process.env.RAZORPAY_KEY_SECRET
        });
    } catch (e) {
        console.error("❌ Razorpay initialization error:", e);
    }
}

/**
 * Route: POST /api/payment/create-order
 * Description: Creates a Razorpay order or returns a mock order if dummy keys are configured
 */
router.post('/create-order', async (req, res) => {
    try {
        const { amount } = req.body;
        if (!amount) {
            return res.status(400).json({ success: false, message: 'Amount is required' });
        }

        // If dummy keys are configured or initialization failed, return a mock order
        if (isDummyKey || !razorpay) {
            console.log("ℹ️ Using Mock Razorpay Order (Dummy keys configured)");
            return res.json({
                success: true,
                order: {
                    id: `order_mock_${Math.random().toString(36).substring(2, 10)}`,
                    amount: Math.round(amount * 100),
                    currency: 'INR',
                    receipt: `receipt_mock_${Date.now()}`
                },
                isMock: true
            });
        }

        const options = {
            amount: Math.round(amount * 100), // paise
            currency: 'INR',
            receipt: `receipt_order_${Date.now()}`
        };

        const order = await razorpay.orders.create(options);
        return res.json({ success: true, order });
    } catch (err) {
        console.warn("⚠️ Razorpay Order creation failed, falling back to mock order:", err.message);
        return res.json({
            success: true,
            order: {
                id: `order_mock_${Math.random().toString(36).substring(2, 10)}`,
                amount: Math.round((req.body.amount || 9999) * 100),
                currency: 'INR',
                receipt: `receipt_mock_${Date.now()}`
            },
            isMock: true,
            warning: "Fallback to mock order due to: " + err.message
        });
    }
});

/**
 * Route: POST /api/payment/verify-signature
 * Description: Verifies the Razorpay payment signature
 */
router.post('/verify-signature', (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        if (!razorpay_order_id || !razorpay_payment_id) {
            return res.status(400).json({ success: false, message: 'Missing payment details' });
        }

        // If it's a mock order, automatically pass verification
        if (razorpay_order_id.startsWith('order_mock_') || isDummyKey) {
            console.log("✅ Mock Payment Signature Verified Successfully");
            return res.json({ success: true, message: 'Mock payment verified successfully' });
        }

        const secret = process.env.RAZORPAY_KEY_SECRET;
        const shasum = crypto.createHmac('sha256', secret);
        shasum.update(`${razorpay_order_id}|${razorpay_payment_id}`);
        const digest = shasum.digest('hex');

        if (digest === razorpay_signature) {
            console.log("✅ Razorpay Payment Signature Verified Successfully");
            return res.json({ success: true, message: 'Payment verified successfully' });
        } else {
            console.warn("❌ Razorpay Signature Verification Failed");
            return res.status(400).json({ success: false, message: 'Invalid payment signature' });
        }
    } catch (err) {
        console.error("❌ Razorpay signature verification error:", err);
        return res.status(500).json({ success: false, message: 'Verification process failed: ' + err.message });
    }
});

/**
 * Route: GET /api/payment/plans
 * Description: Fetches all configured subscription plans
 */
router.get('/plans', (req, res) => {
    return res.json({
        success: true,
        plans
    });
});

module.exports = router;
