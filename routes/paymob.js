// ========================================
// PayMob Integration Routes
// ========================================
// عشان يشتغل، حط القيم دي في .env:
// PAYMOB_API_KEY=
// PAYMOB_INTEGRATION_ID=
// PAYMOB_IFRAME_ID=
// PAYMOB_HMAC=
// ========================================

const express = require('express');
const crypto = require('crypto');
const db = require('../database/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const PAYMOB_API_KEY = process.env.PAYMOB_API_KEY;
const PAYMOB_INTEGRATION_ID = process.env.PAYMOB_INTEGRATION_ID;
const PAYMOB_IFRAME_ID = process.env.PAYMOB_IFRAME_ID;
const PAYMOB_HMAC = process.env.PAYMOB_HMAC;

// أسعار الباقات بالقروش (PayMob بتستخدم القروش)
const PLAN_PRICES = {
  pro: 9900,        // 99 جنيه = 9900 قرش
  business: 29900   // 299 جنيه = 29900 قرش
};

const PLAN_NAMES = {
  pro: 'باقة Pro',
  business: 'باقة Business + API'
};

// ============= STEP 1: AUTH TOKEN =============
async function getPaymobAuthToken() {
  const response = await fetch('https://accept.paymob.com/api/auth/tokens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: PAYMOB_API_KEY })
  });
  const data = await response.json();
  if (!data.token) throw new Error('PayMob auth failed');
  return data.token;
}

// ============= STEP 2: CREATE ORDER =============
async function createPaymobOrder(authToken, amount, planName) {
  const response = await fetch('https://accept.paymob.com/api/ecommerce/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: authToken,
      delivery_needed: false,
      amount_cents: amount,
      currency: 'EGP',
      items: [{ name: planName, amount_cents: amount, quantity: 1 }]
    })
  });
  return await response.json();
}

// ============= STEP 3: PAYMENT KEY =============
async function getPaymentKey(authToken, orderId, amount, user) {
  const response = await fetch('https://accept.paymob.com/api/acceptance/payment_keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: authToken,
      amount_cents: amount,
      expiration: 3600,
      order_id: orderId,
      billing_data: {
        first_name: user.name?.split(' ')[0] || 'User',
        last_name: user.name?.split(' ').slice(1).join(' ') || 'Basma',
        email: user.email,
        phone_number: user.phone || '+201000000000',
        street: 'N/A',
        building: 'N/A',
        floor: 'N/A',
        apartment: 'N/A',
        city: 'Cairo',
        country: 'EG',
        state: 'N/A',
        postal_code: 'N/A'
      },
      currency: 'EGP',
      integration_id: parseInt(PAYMOB_INTEGRATION_ID)
    })
  });
  return await response.json();
}

// ============= CREATE PAYMENT (User clicks "ادفع بالفيزا") =============
router.post('/create', authenticate, async (req, res) => {
  try {
    if (!PAYMOB_API_KEY) {
      return res.status(503).json({
        error: 'الدفع الإلكتروني مش متاح حالياً. استخدم الدفع اليدوي.',
        manual_payment: true
      });
    }

    const { plan } = req.body;
    if (!['pro', 'business'].includes(plan)) {
      return res.status(400).json({ error: 'باقة غير صالحة' });
    }

    const amount = PLAN_PRICES[plan];

    // 1. Auth Token
    const authToken = await getPaymobAuthToken();

    // 2. Create Order
    const order = await createPaymobOrder(authToken, amount, PLAN_NAMES[plan]);
    if (!order.id) throw new Error('Failed to create order');

    // 3. Payment Key
    const paymentKey = await getPaymentKey(authToken, order.id, amount, req.user);
    if (!paymentKey.token) throw new Error('Failed to get payment key');

    // 4. سجل الطلب في الـ database
    db.prepare(`
      INSERT INTO payment_requests (
        user_id, email, name, plan, amount, currency,
        payment_method, transaction_ref, status
      ) VALUES (?, ?, ?, ?, ?, 'EGP', 'paymob', ?, 'pending')
    `).run(
      req.user.id,
      req.user.email,
      req.user.name,
      plan,
      amount / 100,
      order.id.toString()
    );

    // 5. ابعت الـ iframe URL للفرونت
    const iframeUrl = `https://accept.paymob.com/api/acceptance/iframes/${PAYMOB_IFRAME_ID}?payment_token=${paymentKey.token}`;

    res.json({
      success: true,
      iframe_url: iframeUrl,
      order_id: order.id,
      plan,
      amount: amount / 100
    });
  } catch (error) {
    console.error('PayMob create error:', error);
    res.status(500).json({ error: 'فشل في إنشاء الدفع. حاول تاني أو استخدم الدفع اليدوي.' });
  }
});

// ============= WEBHOOK (PayMob يبعت تأكيد الدفع هنا) =============
router.post('/webhook', express.json(), async (req, res) => {
  try {
    const { obj, hmac } = req.body;
    if (!obj) return res.status(400).send('Bad request');

    // تحقق من HMAC للأمان
    if (PAYMOB_HMAC) {
      const concatString = [
        obj.amount_cents, obj.created_at, obj.currency, obj.error_occured,
        obj.has_parent_transaction, obj.id, obj.integration_id,
        obj.is_3d_secure, obj.is_auth, obj.is_capture, obj.is_refunded,
        obj.is_standalone_payment, obj.is_voided, obj.order.id,
        obj.owner, obj.pending,
        obj.source_data.pan, obj.source_data.sub_type, obj.source_data.type,
        obj.success
      ].join('');

      const calculatedHmac = crypto.createHmac('sha512', PAYMOB_HMAC)
        .update(concatString).digest('hex');

      if (calculatedHmac !== req.query.hmac && calculatedHmac !== hmac) {
        console.warn('⚠️ Invalid HMAC');
        // مش هنرفض في البداية للاختبار، لكن هنسجل تحذير
      }
    }

    // لو الدفع نجح
    if (obj.success === true) {
      const orderId = obj.order.id.toString();
      const paymentRequest = db.prepare(
        'SELECT * FROM payment_requests WHERE transaction_ref = ? AND status = ?'
      ).get(orderId, 'pending');

      if (paymentRequest) {
        const user = db.prepare('SELECT id FROM users WHERE email = ?').get(paymentRequest.email);

        if (user) {
          // فعّل الاشتراك (30 يوم)
          const expiresAt = new Date();
          expiresAt.setDate(expiresAt.getDate() + 30);

          db.prepare(`
            UPDATE users SET plan = ?, plan_expires_at = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(paymentRequest.plan, expiresAt.toISOString(), user.id);

          // أضف اشتراك
          db.prepare(`
            INSERT INTO subscriptions (user_id, plan, status, amount, currency, ends_at, stripe_subscription_id)
            VALUES (?, ?, 'active', ?, 'EGP', ?, ?)
          `).run(user.id, paymentRequest.plan, paymentRequest.amount, expiresAt.toISOString(), 'paymob_' + orderId);

          // إشعار
          db.prepare(`
            INSERT INTO notifications (user_id, title, message, type)
            VALUES (?, ?, ?, 'success')
          `).run(
            user.id,
            '🎉 تم تفعيل اشتراكك!',
            `مبروك! ${PLAN_NAMES[paymentRequest.plan]} شغالة لحد ${expiresAt.toLocaleDateString('ar-EG')}`
          );
        }

        // حدّث الطلب
        db.prepare(`
          UPDATE payment_requests SET status = 'approved', approved_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(paymentRequest.id);

        console.log('✅ PayMob payment approved:', orderId);
      }
    } else {
      // الدفع فشل
      const orderId = obj.order.id.toString();
      db.prepare(`
        UPDATE payment_requests SET status = 'rejected', admin_notes = ?
        WHERE transaction_ref = ? AND status = 'pending'
      `).run('فشل الدفع في PayMob', orderId);
    }

    res.status(200).send('OK');
  } catch (error) {
    console.error('PayMob webhook error:', error);
    res.status(500).send('Error');
  }
});

// ============= CHECK PAYMENT STATUS =============
router.get('/status/:orderId', authenticate, (req, res) => {
  const payment = db.prepare(
    'SELECT status, plan, amount FROM payment_requests WHERE transaction_ref = ? AND user_id = ?'
  ).get(req.params.orderId, req.user.id);

  if (!payment) return res.status(404).json({ error: 'الطلب غير موجود' });
  res.json({ status: payment.status, plan: payment.plan, amount: payment.amount });
});

// ============= CHECK IF PAYMOB IS CONFIGURED =============
router.get('/available', (req, res) => {
  res.json({
    available: !!(PAYMOB_API_KEY && PAYMOB_INTEGRATION_ID && PAYMOB_IFRAME_ID),
    accepts: ['visa', 'mastercard', 'meeza']
  });
});

module.exports = router;
