// ========================================
// Hosted Tools Routes (Interactive Menu, BioCard, etc)
// ========================================

const express = require('express');
const { nanoid } = require('nanoid');
const db = require('../database/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// ============= CREATE HOSTED TOOL =============
router.post('/', authenticate, (req, res) => {
  try {
    const { type, title, data } = req.body;

    if (!type || !data) {
      return res.status(400).json({ error: 'النوع والبيانات مطلوبين' });
    }

    // الأدوات Pro فقط
    const proTools = ['imenu', 'biocard', 'landing'];
    if (proTools.includes(type) && req.user.plan === 'free') {
      // اسمح بـ 3 فقط للمجاني
      const count = db.prepare(
        'SELECT COUNT(*) as count FROM hosted_tools WHERE user_id = ? AND type IN (?, ?, ?)'
      ).get(req.user.id, ...proTools);
      if (count.count >= 3) {
        return res.status(403).json({
          error: 'حد المجاني 3 أدوات. اشترك Pro للحصول على عدد غير محدود',
          upgrade: true
        });
      }
    }

    const slug = nanoid(10);
    const result = db.prepare(`
      INSERT INTO hosted_tools (user_id, slug, type, title, data)
      VALUES (?, ?, ?, ?, ?)
    `).run(req.user.id, slug, type, title || 'بدون عنوان', JSON.stringify(data));

    db.prepare('UPDATE users SET points = points + 15 WHERE id = ?').run(req.user.id);

    res.status(201).json({
      success: true,
      tool: {
        id: result.lastInsertRowid,
        slug,
        type,
        title,
        url: `${process.env.SITE_URL}/t/${slug}`,
        public_url: `${process.env.SITE_URL}/t/${slug}`
      }
    });
  } catch (error) {
    console.error('Create tool error:', error);
    res.status(500).json({ error: 'حدث خطأ' });
  }
});

// ============= LIST USER'S HOSTED TOOLS =============
router.get('/', authenticate, (req, res) => {
  const { type, limit = 50 } = req.query;
  let query = 'SELECT id, slug, type, title, views, clicks, orders, is_active, created_at FROM hosted_tools WHERE user_id = ?';
  const params = [req.user.id];

  if (type) {
    query += ' AND type = ?';
    params.push(type);
  }
  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(parseInt(limit));

  const tools = db.prepare(query).all(...params);

  // أضف URLs
  tools.forEach(t => {
    t.url = `${process.env.SITE_URL}/t/${t.slug}`;
  });

  res.json({ tools });
});

// ============= GET SINGLE TOOL =============
router.get('/:id', authenticate, (req, res) => {
  const tool = db.prepare('SELECT * FROM hosted_tools WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!tool) return res.status(404).json({ error: 'الأداة غير موجودة' });

  tool.data = JSON.parse(tool.data);
  tool.url = `${process.env.SITE_URL}/t/${tool.slug}`;
  res.json({ tool });
});

// ============= UPDATE TOOL =============
router.put('/:id', authenticate, (req, res) => {
  try {
    const tool = db.prepare('SELECT * FROM hosted_tools WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!tool) return res.status(404).json({ error: 'الأداة غير موجودة' });

    const { title, data, isActive } = req.body;
    db.prepare(`
      UPDATE hosted_tools SET
        title = ?, data = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      title || tool.title,
      data ? JSON.stringify(data) : tool.data,
      isActive !== undefined ? (isActive ? 1 : 0) : tool.is_active,
      tool.id
    );

    res.json({ success: true, message: 'تم التحديث' });
  } catch (error) {
    res.status(500).json({ error: 'حدث خطأ' });
  }
});

// ============= DELETE TOOL =============
router.delete('/:id', authenticate, (req, res) => {
  const result = db.prepare('DELETE FROM hosted_tools WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'الأداة غير موجودة' });
  res.json({ success: true });
});

module.exports = router;
