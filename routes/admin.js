// ========================================
// Admin Dashboard Routes
// ========================================

const express = require('express');
const db = require('../database/db');
const { authenticate, adminOnly } = require('../middleware/auth');

const router = express.Router();

// كل المسارات تتطلب مصادقة + Admin
router.use(authenticate, adminOnly);

// ============= ADMIN STATS =============
router.get('/stats', (req, res) => {
  const totalUsers = db.prepare('SELECT COUNT(*) as count FROM users').get();
  const proUsers = db.prepare("SELECT COUNT(*) as count FROM users WHERE plan = 'pro'").get();
  const businessUsers = db.prepare("SELECT COUNT(*) as count FROM users WHERE plan = 'business'").get();
  const totalQRs = db.prepare('SELECT COUNT(*) as count FROM qr_codes').get();
  const totalScans = db.prepare('SELECT SUM(scans) as total FROM qr_codes').get();
  const todaySignups = db.prepare("SELECT COUNT(*) as count FROM users WHERE date(created_at) = date('now')").get();
  const monthlyRevenue = db.prepare(`
    SELECT SUM(amount) as total FROM subscriptions
    WHERE status = 'active' AND starts_at >= date('now', 'start of month')
  `).get();

  res.json({
    users: {
      total: totalUsers.count,
      free: totalUsers.count - proUsers.count - businessUsers.count,
      pro: proUsers.count,
      business: businessUsers.count,
      today_signups: todaySignups.count
    },
    qr_codes: { total: totalQRs.count, total_scans: totalScans.total || 0 },
    revenue: { monthly: monthlyRevenue.total || 0 }
  });
});

// ============= LIST ALL USERS =============
router.get('/users', (req, res) => {
  const { search, plan, limit = 50, offset = 0 } = req.query;

  let query = 'SELECT id, email, name, phone, plan, points, streak, created_at, last_login FROM users WHERE 1=1';
  const params = [];

  if (search) { query += ' AND (email LIKE ? OR name LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  if (plan) { query += ' AND plan = ?'; params.push(plan); }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit), parseInt(offset));

  const users = db.prepare(query).all(...params);
  res.json({ users });
});

// ============= UPDATE USER PLAN =============
router.put('/users/:id/plan', (req, res) => {
  const { plan, expiresAt } = req.body;
  if (!['free', 'pro', 'business'].includes(plan)) {
    return res.status(400).json({ error: 'خطة غير صالحة' });
  }

  db.prepare('UPDATE users SET plan = ?, plan_expires_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(plan, expiresAt || null, req.params.id);

  res.json({ success: true, message: 'تم التحديث' });
});

// ============= DELETE USER =============
router.delete('/users/:id', (req, res) => {
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });
  res.json({ success: true, message: 'تم الحذف' });
});

// ============= TOP USERS =============
router.get('/top-users', (req, res) => {
  const byPoints = db.prepare(`
    SELECT id, name, email, points, plan FROM users
    ORDER BY points DESC LIMIT 10
  `).all();

  const byQRs = db.prepare(`
    SELECT u.id, u.name, u.email, COUNT(q.id) as qr_count
    FROM users u LEFT JOIN qr_codes q ON q.user_id = u.id
    GROUP BY u.id ORDER BY qr_count DESC LIMIT 10
  `).all();

  res.json({ by_points: byPoints, by_qrs: byQRs });
});

module.exports = router;
