// ========================================
// QR Codes Routes
// ========================================

const express = require('express');
const QRCode = require('qrcode');
const { nanoid } = require('nanoid');
const db = require('../database/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// ============= LIST USER'S QR CODES =============
router.get('/', authenticate, (req, res) => {
  const { type, search, limit = 50, offset = 0 } = req.query;

  let query = 'SELECT * FROM qr_codes WHERE user_id = ?';
  const params = [req.user.id];

  if (type) { query += ' AND type = ?'; params.push(type); }
  if (search) { query += ' AND (title LIKE ? OR content LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit), parseInt(offset));

  const codes = db.prepare(query).all(...params);
  const total = db.prepare('SELECT COUNT(*) as count FROM qr_codes WHERE user_id = ?').get(req.user.id);

  res.json({ codes, total: total.count, limit: parseInt(limit), offset: parseInt(offset) });
});

// ============= CREATE QR CODE =============
router.post('/', authenticate, async (req, res) => {
  try {
    const { type, title, content, color, hasLogo, isDynamic, redirectUrl, password, expiresAt } = req.body;

    if (!type || !content) {
      return res.status(400).json({ error: 'النوع والمحتوى مطلوبين' });
    }

    // تحقق من حدود الخطة المجانية
    if (req.user.plan === 'free') {
      const count = db.prepare('SELECT COUNT(*) as count FROM qr_codes WHERE user_id = ?').get(req.user.id);
      if (count.count >= 50) {
        return res.status(403).json({
          error: 'وصلت للحد الأقصى (50 QR) في الخطة المجانية',
          upgrade: true
        });
      }
    }

    const dynamicId = isDynamic ? nanoid(8) : null;
    const qrContent = isDynamic ? `${process.env.SITE_URL}/r/${dynamicId}` : content;

    // ولّد صورة QR
    const imageData = await QRCode.toDataURL(qrContent, {
      width: 300,
      margin: 2,
      color: { dark: color || '#000000', light: '#FFFFFF' },
      errorCorrectionLevel: 'H'
    });

    const result = db.prepare(`
      INSERT INTO qr_codes (
        user_id, type, title, content, color, has_logo,
        image_data, is_dynamic, dynamic_id, redirect_url, password, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.user.id, type, title || null, content,
      color || '#000000', hasLogo ? 1 : 0,
      imageData, isDynamic ? 1 : 0, dynamicId,
      redirectUrl || content, password || null, expiresAt || null
    );

    // أضف نقاط
    db.prepare('UPDATE users SET points = points + 10 WHERE id = ?').run(req.user.id);

    const qr = db.prepare('SELECT * FROM qr_codes WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ success: true, qr });
  } catch (error) {
    console.error('Create QR error:', error);
    res.status(500).json({ error: 'حدث خطأ في الإنشاء' });
  }
});

// ============= GET SINGLE QR =============
router.get('/:id', authenticate, (req, res) => {
  const qr = db.prepare('SELECT * FROM qr_codes WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!qr) return res.status(404).json({ error: 'QR Code غير موجود' });

  // إحصائيات
  const scansToday = db.prepare(`
    SELECT COUNT(*) as count FROM scan_logs
    WHERE qr_code_id = ? AND scanned_at >= date('now', 'start of day')
  `).get(qr.id);

  const scansThisWeek = db.prepare(`
    SELECT COUNT(*) as count FROM scan_logs
    WHERE qr_code_id = ? AND scanned_at >= date('now', '-7 days')
  `).get(qr.id);

  res.json({ qr, stats: { scans_today: scansToday.count, scans_this_week: scansThisWeek.count } });
});

// ============= UPDATE QR (للـ Dynamic) =============
router.put('/:id', authenticate, async (req, res) => {
  try {
    const qr = db.prepare('SELECT * FROM qr_codes WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!qr) return res.status(404).json({ error: 'QR Code غير موجود' });

    if (!qr.is_dynamic) {
      return res.status(400).json({ error: 'يمكن تعديل QR Codes الديناميكية فقط' });
    }

    const { title, redirectUrl, isActive } = req.body;

    db.prepare(`
      UPDATE qr_codes SET title = ?, redirect_url = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(title || qr.title, redirectUrl || qr.redirect_url, isActive !== undefined ? (isActive ? 1 : 0) : qr.is_active, qr.id);

    res.json({ success: true, message: 'تم التحديث' });
  } catch (error) {
    res.status(500).json({ error: 'حدث خطأ' });
  }
});

// ============= DELETE QR =============
router.delete('/:id', authenticate, (req, res) => {
  const result = db.prepare('DELETE FROM qr_codes WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'QR Code غير موجود' });
  res.json({ success: true, message: 'تم الحذف' });
});

// ============= ANALYTICS لـ QR محدد =============
router.get('/:id/analytics', authenticate, (req, res) => {
  const qr = db.prepare('SELECT * FROM qr_codes WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!qr) return res.status(404).json({ error: 'QR Code غير موجود' });

  // مسحات بالساعة (آخر 24 ساعة)
  const byHour = db.prepare(`
    SELECT strftime('%H', scanned_at) as hour, COUNT(*) as count
    FROM scan_logs WHERE qr_code_id = ? AND scanned_at >= datetime('now', '-1 day')
    GROUP BY hour ORDER BY hour
  `).all(qr.id);

  // مسحات باليوم (آخر 30 يوم)
  const byDay = db.prepare(`
    SELECT date(scanned_at) as day, COUNT(*) as count
    FROM scan_logs WHERE qr_code_id = ? AND scanned_at >= date('now', '-30 days')
    GROUP BY day ORDER BY day
  `).all(qr.id);

  // أكثر الدول مسحاً
  const byCountry = db.prepare(`
    SELECT country, COUNT(*) as count FROM scan_logs
    WHERE qr_code_id = ? AND country IS NOT NULL
    GROUP BY country ORDER BY count DESC LIMIT 10
  `).all(qr.id);

  // أنواع الأجهزة
  const byDevice = db.prepare(`
    SELECT device_type, COUNT(*) as count FROM scan_logs
    WHERE qr_code_id = ? AND device_type IS NOT NULL
    GROUP BY device_type
  `).all(qr.id);

  res.json({
    qr_id: qr.id,
    total_scans: qr.scans,
    unique_scans: qr.unique_scans,
    by_hour: byHour,
    by_day: byDay,
    by_country: byCountry,
    by_device: byDevice
  });
});

module.exports = router;
