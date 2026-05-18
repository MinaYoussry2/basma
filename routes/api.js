// ========================================
// Public API Routes (for Developers)
// ========================================

const express = require('express');
const QRCode = require('qrcode');
const { authenticateAPI } = require('../middleware/auth');

const router = express.Router();

// ============= GENERATE QR (API) =============
// GET /api/v1/qr?text=hello&color=red&format=png&key=YOUR_KEY
router.get('/qr', authenticateAPI, async (req, res) => {
  try {
    const { text, color = '#000000', size = 300, format = 'png' } = req.query;

    if (!text) {
      return res.status(400).json({ error: 'parameter "text" is required' });
    }

    const options = {
      width: Math.min(parseInt(size), 1000),
      margin: 2,
      color: { dark: color, light: '#FFFFFF' },
      errorCorrectionLevel: 'H'
    };

    if (format === 'svg') {
      const svg = await QRCode.toString(text, { ...options, type: 'svg' });
      res.set('Content-Type', 'image/svg+xml');
      return res.send(svg);
    }

    if (format === 'json') {
      const dataUrl = await QRCode.toDataURL(text, options);
      return res.json({ success: true, qr: dataUrl, text });
    }

    // Default: PNG
    const buffer = await QRCode.toBuffer(text, options);
    res.set('Content-Type', 'image/png');
    res.send(buffer);
  } catch (error) {
    console.error('API QR error:', error);
    res.status(500).json({ error: 'Failed to generate QR Code' });
  }
});

// ============= GENERATE QR (POST - للنصوص الطويلة) =============
router.post('/qr', authenticateAPI, async (req, res) => {
  try {
    const { text, color = '#000000', size = 300, format = 'json' } = req.body;
    if (!text) return res.status(400).json({ error: 'text is required' });

    const options = {
      width: Math.min(parseInt(size), 1000),
      margin: 2,
      color: { dark: color, light: '#FFFFFF' },
      errorCorrectionLevel: 'H'
    };

    const dataUrl = await QRCode.toDataURL(text, options);
    res.json({ success: true, qr: dataUrl, format: 'data-url' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate QR Code' });
  }
});

// ============= API USAGE STATS =============
router.get('/usage', authenticateAPI, (req, res) => {
  const db = require('../database/db');

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const monthly = db.prepare(`
    SELECT COUNT(*) as count FROM api_usage
    WHERE user_id = ? AND created_at >= ?
  `).get(req.user.id, monthStart.toISOString());

  const today = db.prepare(`
    SELECT COUNT(*) as count FROM api_usage
    WHERE user_id = ? AND created_at >= date('now', 'start of day')
  `).get(req.user.id);

  const total = db.prepare('SELECT COUNT(*) as count FROM api_usage WHERE user_id = ?').get(req.user.id);

  res.json({
    plan: req.user.plan,
    monthly_limit: 10000,
    used_this_month: monthly.count,
    remaining: 10000 - monthly.count,
    used_today: today.count,
    total_lifetime: total.count
  });
});

// ============= API DOCUMENTATION =============
router.get('/docs', (req, res) => {
  res.json({
    title: 'بصمة API v1',
    base_url: `${process.env.SITE_URL}/api/v1`,
    authentication: 'Header: X-API-Key: YOUR_KEY OR ?api_key=YOUR_KEY',
    rate_limit: '10,000 requests/month (Business plan)',
    endpoints: [
      {
        method: 'GET',
        path: '/qr',
        params: { text: 'required', color: '#000000', size: '300', format: 'png|svg|json' },
        example: '/api/v1/qr?text=Hello&color=red&format=png&api_key=YOUR_KEY'
      },
      {
        method: 'POST',
        path: '/qr',
        body: { text: 'string', color: 'string', size: 'number', format: 'json' }
      },
      {
        method: 'GET',
        path: '/usage',
        description: 'Get your API usage statistics'
      }
    ],
    support: 'hello@basma.app'
  });
});

module.exports = router;
