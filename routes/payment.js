// ========================================
// Payment Requests Routes
// ========================================

const express = require('express');
const db = require('../database/db');
const { authenticate, adminOnly } = require('../middleware/auth');

const router = express.Router();

// ============= SUBMIT PAYMENT REQUEST =============
router.post('/request', (req, res) => {
  try {
    const { email, name, phone, plan, amount, paymentMethod, transactionRef, receiptImage, userId } = req.body;

    if (!email || !plan || !amount) {
      return res.status(400).json({ error: 'البريد، الباقة، والمبلغ مطلوبين' });
    }

    if (!['pro', 'business'].includes(plan)) {
      return res.status(400).json({ error: 'باقة غير صالحة' });
    }

    // لو في user_id (مسجل دخول)، استخدمه
    let actualUserId = userId;
    if (!actualUserId) {
      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      actualUserId = user ? user.id : null;
    }

    const result = db.prepare(`
      INSERT INTO payment_requests (
        user_id, email, name, phone, plan, amount,
        payment_method, transaction_ref, receipt_image
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      actualUserId, email, name || null, phone || null,
      plan, amount, paymentMethod || null,
      transactionRef || null, receiptImage || null
    );

    // إشعار للمستخدم لو مسجل
    if (actualUserId) {
      db.prepare(`
        INSERT INTO notifications (user_id, title, message, type)
        VALUES (?, ?, ?, 'info')
      `).run(
        actualUserId,
        'تم استلام طلب الاشتراك ✅',
        `طلب اشتراك ${plan === 'pro' ? 'Pro' : 'Business'} قيد المراجعة. هيتفعّل خلال ساعة`
      );
    }

    res.status(201).json({
      success: true,
      message: 'تم تسجيل طلبك بنجاح! هنفعّل الاشتراك خلال ساعة',
      request_id: result.lastInsertRowid
    });
  } catch (error) {
    console.error('Payment request error:', error);
    res.status(500).json({ error: 'حدث خطأ' });
  }
});

// ============= USER: GET MY PAYMENT REQUESTS =============
router.get('/my-requests', authenticate, (req, res) => {
  const requests = db.prepare(`
    SELECT id, plan, amount, currency, payment_method, status, created_at, approved_at
    FROM payment_requests WHERE user_id = ? OR email = ?
    ORDER BY created_at DESC LIMIT 50
  `).all(req.user.id, req.user.email);
  res.json({ requests });
});

// ============= ADMIN: LIST ALL REQUESTS =============
router.get('/admin/all', authenticate, adminOnly, (req, res) => {
  const { status, limit = 100 } = req.query;
  let query = 'SELECT * FROM payment_requests';
  const params = [];

  if (status) {
    query += ' WHERE status = ?';
    params.push(status);
  }
  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(parseInt(limit));

  const requests = db.prepare(query).all(...params);

  // إحصائيات
  const stats = {
    pending: db.prepare("SELECT COUNT(*) as c FROM payment_requests WHERE status = 'pending'").get().c,
    approved: db.prepare("SELECT COUNT(*) as c FROM payment_requests WHERE status = 'approved'").get().c,
    rejected: db.prepare("SELECT COUNT(*) as c FROM payment_requests WHERE status = 'rejected'").get().c,
    total_revenue: db.prepare("SELECT SUM(amount) as t FROM payment_requests WHERE status = 'approved'").get().t || 0
  };

  res.json({ requests, stats });
});

// ============= ADMIN: APPROVE PAYMENT =============
router.post('/admin/:id/approve', authenticate, adminOnly, (req, res) => {
  try {
    const request = db.prepare('SELECT * FROM payment_requests WHERE id = ?').get(req.params.id);
    if (!request) return res.status(404).json({ error: 'الطلب غير موجود' });
    if (request.status !== 'pending') return res.status(400).json({ error: 'الطلب اتعالج قبل كده' });

    // ابحث عن المستخدم أو أنشئه
    let user = db.prepare('SELECT id FROM users WHERE email = ?').get(request.email);

    if (user) {
      // فعّل الاشتراك (30 يوم)
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);

      db.prepare(`
        UPDATE users SET plan = ?, plan_expires_at = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(request.plan, expiresAt.toISOString(), user.id);

      // أضف إشتراك
      db.prepare(`
        INSERT INTO subscriptions (user_id, plan, status, amount, currency, ends_at)
        VALUES (?, ?, 'active', ?, 'EGP', ?)
      `).run(user.id, request.plan, request.amount, expiresAt.toISOString());

      // إشعار
      db.prepare(`
        INSERT INTO notifications (user_id, title, message, type)
        VALUES (?, ?, ?, 'success')
      `).run(
        user.id,
        '🎉 تم تفعيل اشتراكك!',
        `مبروك! باقة ${request.plan === 'pro' ? 'Pro' : 'Business'} شغالة لحد ${expiresAt.toLocaleDateString('ar-EG')}`
      );
    }

    // حدّث الطلب
    db.prepare(`
      UPDATE payment_requests SET status = 'approved', approved_by = ?, approved_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(req.user.id, request.id);

    res.json({ success: true, message: 'تم تفعيل الاشتراك ✅' });
  } catch (error) {
    console.error('Approve error:', error);
    res.status(500).json({ error: 'حدث خطأ' });
  }
});

// ============= ADMIN: REJECT PAYMENT =============
router.post('/admin/:id/reject', authenticate, adminOnly, (req, res) => {
  const { notes } = req.body;
  const result = db.prepare(`
    UPDATE payment_requests SET status = 'rejected', admin_notes = ?, approved_by = ?, approved_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'pending'
  `).run(notes || 'مرفوض', req.user.id, req.params.id);

  if (result.changes === 0) return res.status(400).json({ error: 'الطلب اتعالج بالفعل' });
  res.json({ success: true, message: 'تم الرفض' });
});

module.exports = router;
