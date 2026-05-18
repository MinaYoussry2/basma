// ========================================
// Dynamic QR Redirect Handler
// ========================================

const express = require('express');
const db = require('../database/db');

const router = express.Router();

// كشف نوع الجهاز
function getDeviceType(userAgent) {
  if (!userAgent) return 'unknown';
  if (/mobile/i.test(userAgent)) return 'mobile';
  if (/tablet|ipad/i.test(userAgent)) return 'tablet';
  return 'desktop';
}

// ============= REDIRECT (Dynamic QR Scans) =============
// /r/:dynamicId
router.get('/r/:dynamicId', (req, res) => {
  const { dynamicId } = req.params;

  const qr = db.prepare('SELECT * FROM qr_codes WHERE dynamic_id = ? AND is_active = 1').get(dynamicId);

  if (!qr) {
    return res.status(404).send(`
      <!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
      <title>غير موجود | بصمة</title>
      <style>body{font-family:Arial;text-align:center;padding:60px;background:#1a1a2e;color:white}</style>
      </head><body>
      <h1>🚫 الرابط غير موجود</h1>
      <p>هذا QR Code تم حذفه أو تعطيله</p>
      <a href="https://basma.app" style="color:#e94560">العودة لبصمة</a>
      </body></html>
    `);
  }

  // تحقق من تاريخ الانتهاء
  if (qr.expires_at && new Date(qr.expires_at) < new Date()) {
    return res.status(410).send(`
      <!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
      <title>منتهي | بصمة</title>
      <style>body{font-family:Arial;text-align:center;padding:60px;background:#1a1a2e;color:white}</style>
      </head><body><h1>⏰ هذا الرابط منتهي</h1></body></html>
    `);
  }

  // تحقق من كلمة المرور
  if (qr.password && req.query.pwd !== qr.password) {
    return res.send(`
      <!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
      <title>محمي بكلمة مرور | بصمة</title>
      <style>body{font-family:Arial;text-align:center;padding:60px;background:#1a1a2e;color:white}
      input{padding:12px;border-radius:8px;border:1px solid #555;background:#16213e;color:white}
      button{padding:12px 24px;background:#e94560;border:none;color:white;border-radius:8px;cursor:pointer;margin:10px}</style>
      </head><body>
      <h1>🔒 محمي بكلمة مرور</h1>
      <form><input name="pwd" type="password" placeholder="كلمة المرور"><br><br><button>دخول</button></form>
      </body></html>
    `);
  }

  // سجل المسح
  const userAgent = req.headers['user-agent'];
  const ip = req.ip || req.connection.remoteAddress;
  const deviceType = getDeviceType(userAgent);

  db.prepare(`
    INSERT INTO scan_logs (qr_code_id, ip_address, user_agent, device_type)
    VALUES (?, ?, ?, ?)
  `).run(qr.id, ip, userAgent, deviceType);

  // حدث الإحصائيات
  const isUnique = !db.prepare(`
    SELECT 1 FROM scan_logs WHERE qr_code_id = ? AND ip_address = ? AND id != last_insert_rowid()
  `).get(qr.id, ip);

  db.prepare(`
    UPDATE qr_codes SET scans = scans + 1,
      unique_scans = unique_scans + ?,
      last_scanned_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(isUnique ? 1 : 0, qr.id);

  // Redirect
  res.redirect(qr.redirect_url || qr.content);
});

module.exports = router;
