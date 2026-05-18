// ========================================
// بصمة Backend - Main Server
// ========================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ============= MIDDLEWARES =============
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(cors({
  origin: (process.env.ALLOWED_ORIGINS || '*').split(','),
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate Limiting
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { error: 'كتر من الطلبات، حاول بعد شوية' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'كتر من محاولات التسجيل، حاول بعد 15 دقيقة' }
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: 'Rate limit exceeded' }
});

// ============= ROUTES =============
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api', generalLimiter);

app.use('/api/auth', require('./routes/auth'));
app.use('/api/qr', require('./routes/qr'));
app.use('/api/payment', require('./routes/payment'));
app.use('/api/paymob', require('./routes/paymob'));
app.use('/api/tools', require('./routes/tools'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/v1', apiLimiter, require('./routes/api'));

// Public routes (للأدوات المستضافة + Dynamic QR redirect)
app.use('/', require('./routes/tool-renderer'));
app.use('/', require('./routes/redirect'));

// Static (frontend)
app.use(express.static(path.join(__dirname, 'public')));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Root
app.get('/api', (req, res) => {
  res.json({
    name: 'بصمة API',
    version: '1.0.0',
    description: 'أدوات عربية ذكية',
    endpoints: {
      auth: '/api/auth/{register,login,me}',
      qr: '/api/qr',
      api: '/api/v1/qr',
      docs: '/api/v1/docs'
    },
    homepage: process.env.SITE_URL
  });
});

// 404
app.use((req, res) => res.status(404).json({ error: 'المسار غير موجود' }));

// Error handler
app.use((err, req, res, next) => {
  console.error('❌ Error:', err);
  res.status(err.status || 500).json({ error: err.message || 'خطأ في السيرفر' });
});

// ============= START SERVER =============
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════╗
║   🚀 بصمة Backend متاح على البورت ${PORT}   ║
║   📡 http://localhost:${PORT}                ║
║   📚 API Docs: /api/v1/docs                ║
║   ❤️  Health: /health                       ║
╚════════════════════════════════════════════╝
  `);
});

module.exports = app;
