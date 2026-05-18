// ========================================
// Authentication Middleware
// ========================================

const jwt = require('jsonwebtoken');
const db = require('../database/db');

const JWT_SECRET = process.env.JWT_SECRET || 'basma-secret';

// تحقق من JWT Token
function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'لازم تسجل دخول الأول' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = db.prepare('SELECT id, email, name, plan, plan_expires_at, points, is_admin FROM users WHERE id = ?').get(decoded.userId);
    if (!user) {
      return res.status(401).json({ error: 'المستخدم غير موجود' });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'التوكين غير صالح' });
  }
}

// تحقق من API Key (للـ developers)
function authenticateAPI(req, res, next) {
  try {
    const apiKey = req.headers['x-api-key'] || req.query.api_key;
    if (!apiKey) {
      return res.status(401).json({ error: 'لازم تبعت API Key' });
    }

    const user = db.prepare('SELECT id, email, name, plan, plan_expires_at FROM users WHERE api_key = ?').get(apiKey);
    if (!user) {
      return res.status(401).json({ error: 'API Key غير صالح' });
    }

    // تحقق من خطة Business
    if (user.plan !== 'business') {
      return res.status(403).json({ error: 'الـ API متاح لخطة Business فقط' });
    }

    // تحقق من حد الاستخدام (10,000 طلب/شهر)
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const usage = db.prepare('SELECT COUNT(*) as count FROM api_usage WHERE user_id = ? AND created_at >= ?').get(user.id, monthStart.toISOString());

    if (usage.count >= 10000) {
      return res.status(429).json({ error: 'تخطيت الحد الشهري (10,000 طلب)' });
    }

    req.user = user;

    // سجل الاستخدام
    res.on('finish', () => {
      db.prepare('INSERT INTO api_usage (user_id, endpoint, method, status_code, ip_address) VALUES (?, ?, ?, ?, ?)')
        .run(user.id, req.originalUrl, req.method, res.statusCode, req.ip);
    });

    next();
  } catch (error) {
    return res.status(401).json({ error: 'خطأ في المصادقة' });
  }
}

// تحقق من Admin
function adminOnly(req, res, next) {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({ error: 'صلاحيات مطلوبة' });
  }
  next();
}

// تحقق من خطة Pro أو Business
function requirePro(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'لازم تسجل دخول' });
  if (req.user.plan === 'free') {
    return res.status(403).json({ error: 'هذه الميزة متاحة لخطة Pro فقط', upgrade: true });
  }
  next();
}

module.exports = { authenticate, authenticateAPI, adminOnly, requirePro };
