// ========================================
// Auth Routes
// ========================================

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { nanoid } = require('nanoid');
const db = require('../database/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'basma-secret';
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '30d';

// ============= REGISTER =============
router.post('/register', async (req, res) => {
  try {
    const { email, password, name, phone, referralCode } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({ error: 'البريد، كلمة المرور، والاسم مطلوبة' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'كلمة المرور لازم تكون 6 حروف على الأقل' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'البريد الإلكتروني مسجل بالفعل' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const apiKey = 'bsma_' + nanoid(32);

    const result = db.prepare(`
      INSERT INTO users (email, password, name, phone, api_key, points, streak)
      VALUES (?, ?, ?, ?, ?, 50, 1)
    `).run(email, hashedPassword, name, phone || null, apiKey);

    const userId = result.lastInsertRowid;

    // أنشئ حساب affiliate تلقائي
    const refCode = 'BSMA-' + nanoid(8).toUpperCase();
    db.prepare('INSERT INTO affiliates (user_id, referral_code) VALUES (?, ?)').run(userId, refCode);

    // لو في كود إحالة، سجله
    if (referralCode) {
      const affiliate = db.prepare('SELECT id FROM affiliates WHERE referral_code = ?').get(referralCode);
      if (affiliate) {
        db.prepare('INSERT INTO referrals (affiliate_id, referred_user_id) VALUES (?, ?)').run(affiliate.id, userId);
        db.prepare('UPDATE affiliates SET total_referrals = total_referrals + 1 WHERE id = ?').run(affiliate.id);
      }
    }

    // إشعار ترحيب
    db.prepare(`
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, ?, ?, 'success')
    `).run(userId, 'أهلاً بيك في بصمة! 🎉', 'حصلت على 50 نقطة هدية ترحيب');

    const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

    res.status(201).json({
      success: true,
      message: 'تم التسجيل بنجاح',
      token,
      user: { id: userId, email, name, plan: 'free', points: 50 }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'حدث خطأ في التسجيل' });
  }
});

// ============= LOGIN =============
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'البريد وكلمة المرور مطلوبين' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) {
      return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
    }

    // تحديث آخر تسجيل دخول وحساب الـ streak
    const today = new Date().toDateString();
    const lastLogin = user.last_login ? new Date(user.last_login).toDateString() : null;
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    let newStreak = user.streak;
    if (lastLogin !== today) {
      newStreak = lastLogin === yesterday ? newStreak + 1 : 1;
      db.prepare('UPDATE users SET last_login = CURRENT_TIMESTAMP, streak = ? WHERE id = ?').run(newStreak, user.id);
    }

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

    res.json({
      success: true,
      message: 'تم تسجيل الدخول',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        plan: user.plan,
        points: user.points,
        streak: newStreak,
        is_admin: !!user.is_admin
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'حدث خطأ في تسجيل الدخول' });
  }
});

// ============= GET PROFILE =============
router.get('/me', authenticate, (req, res) => {
  const user = db.prepare(`
    SELECT id, email, name, phone, plan, plan_expires_at, api_key, points, streak,
           last_login, is_admin, email_verified, created_at
    FROM users WHERE id = ?
  `).get(req.user.id);

  const affiliate = db.prepare('SELECT * FROM affiliates WHERE user_id = ?').get(req.user.id);
  const qrCount = db.prepare('SELECT COUNT(*) as count FROM qr_codes WHERE user_id = ?').get(req.user.id);
  const totalScans = db.prepare(`
    SELECT COALESCE(SUM(scans), 0) as total FROM qr_codes WHERE user_id = ?
  `).get(req.user.id);

  res.json({
    user,
    affiliate,
    stats: {
      total_qrs: qrCount.count,
      total_scans: totalScans.total
    }
  });
});

// ============= UPDATE PROFILE =============
router.put('/me', authenticate, async (req, res) => {
  try {
    const { name, phone, currentPassword, newPassword } = req.body;

    if (newPassword) {
      const user = db.prepare('SELECT password FROM users WHERE id = ?').get(req.user.id);
      const isValid = await bcrypt.compare(currentPassword || '', user.password);
      if (!isValid) return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة' });

      const hashed = await bcrypt.hash(newPassword, 10);
      db.prepare('UPDATE users SET password = ?, name = ?, phone = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(hashed, name || req.user.name, phone, req.user.id);
    } else {
      db.prepare('UPDATE users SET name = ?, phone = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(name || req.user.name, phone, req.user.id);
    }

    res.json({ success: true, message: 'تم التحديث' });
  } catch (error) {
    res.status(500).json({ error: 'حدث خطأ' });
  }
});

// ============= REGENERATE API KEY =============
router.post('/regenerate-api-key', authenticate, (req, res) => {
  if (req.user.plan !== 'business') {
    return res.status(403).json({ error: 'الـ API متاح لخطة Business فقط' });
  }
  const newKey = 'bsma_' + nanoid(32);
  db.prepare('UPDATE users SET api_key = ? WHERE id = ?').run(newKey, req.user.id);
  res.json({ success: true, api_key: newKey });
});

module.exports = router;
