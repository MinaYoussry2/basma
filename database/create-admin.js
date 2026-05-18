// ========================================
// Create Admin User Script
// ========================================
// شغّله مرة واحدة: node database/create-admin.js

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const bcrypt = require('bcryptjs');
const { nanoid } = require('nanoid');
const db = require('./db');

const readline = require('readline');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function ask(q) {
  return new Promise(resolve => rl.question(q, ans => resolve(ans)));
}

async function main() {
  console.log('\n🔐 إنشاء حساب Admin جديد\n');

  const email = await ask('📧 الإيميل: ');
  const password = await ask('🔑 كلمة المرور (6 حروف على الأقل): ');
  const name = await ask('👤 الاسم: ');

  if (!email || !password || password.length < 6 || !name) {
    console.log('❌ بيانات غير صحيحة');
    rl.close();
    return;
  }

  // تحقق إن الإيميل مش موجود
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    console.log('⚠️  الإيميل موجود بالفعل، سيتم تحويله لـ Admin...');
    db.prepare('UPDATE users SET is_admin = 1, plan = "business" WHERE email = ?').run(email);
    console.log('✅ تم تحويله إلى Admin!');
    rl.close();
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const apiKey = 'bsma_admin_' + nanoid(32);

  db.prepare(`
    INSERT INTO users (email, password, name, plan, api_key, points, is_admin, email_verified)
    VALUES (?, ?, ?, 'business', ?, 1000, 1, 1)
  `).run(email, hashedPassword, name, apiKey);

  console.log('\n✅ تم إنشاء حساب Admin بنجاح!\n');
  console.log('📧 الإيميل:', email);
  console.log('🔑 كلمة المرور: [محفوظة بأمان]');
  console.log('🔐 API Key:', apiKey);
  console.log('\n🚀 سجّل دخول من: http://localhost:3000/admin.html\n');

  rl.close();
}

main().catch(err => {
  console.error('❌ خطأ:', err);
  rl.close();
});
