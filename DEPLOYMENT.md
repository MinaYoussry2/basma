# 🚀 دليل النشر — بصمة Backend

## الخطوات بالترتيب

### الخطوة 1: ارفع الكود على GitHub

```bash
cd basma-backend
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/basma-backend.git
git push -u origin main
```

---

### الخطوة 2: انشر على Railway.app (مجاني للبداية) ⭐

1. روح على [railway.app](https://railway.app)
2. اضغط **Start a New Project**
3. اختار **Deploy from GitHub repo**
4. اختار الـ repo بتاع `basma-backend`
5. Railway هيشتغل أوتوماتيك!

#### Environment Variables في Railway:
```
PORT=3000
NODE_ENV=production
JWT_SECRET=ضع_هنا_secret_طويل_جدا
JWT_EXPIRES_IN=30d
DB_PATH=./database/basma.db
SITE_URL=https://basma-api.up.railway.app
ALLOWED_ORIGINS=https://basma.app,https://www.basma.app
ADMIN_EMAIL=admin@basma.app
```

#### بعد النشر:
- هتاخد URL زي: `https://basma-api.up.railway.app`
- جرب: `https://basma-api.up.railway.app/health` ✅

---

### الخطوة 3: اربط Custom Domain

في Railway:
1. Settings → Networking → Custom Domain
2. أضف: `api.basma.app`
3. روح Cloudflare/Namecheap وضيف CNAME record:
   ```
   api.basma.app → CNAME → basma-api.up.railway.app
   ```

---

### الخطوة 4: انشر Frontend على Vercel

1. روح [vercel.com](https://vercel.com)
2. ارفع الـ HTML file أو اعمل deploy للـ repo
3. هيديك URL زي: `basma.vercel.app`
4. اربط الـ domain: `basma.app`

---

### الخطوة 5: عدّل الـ Frontend ليتصل بالـ Backend

في ملف `basma-v2.html`، أضف في أول الـ `<script>`:

```javascript
const API_URL = 'https://api.basma.app';
const FRONTEND_URL = 'https://basma.app';

// Helper functions
async function api(endpoint, options = {}) {
  const token = localStorage.getItem('basma_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` }),
    ...options.headers
  };
  
  const res = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  return res.json();
}

// Login
async function loginUser(email, password) {
  const data = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  if (data.token) {
    localStorage.setItem('basma_token', data.token);
    localStorage.setItem('basma_user', JSON.stringify(data.user));
    return true;
  }
  return false;
}

// Register
async function registerUser(email, password, name, phone) {
  const data = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, name, phone })
  });
  if (data.token) {
    localStorage.setItem('basma_token', data.token);
    return true;
  }
  return false;
}
```

---

## 💳 الخطوة 6: تفعيل Stripe للدفع

### أ) سجّل في Stripe
1. روح [stripe.com](https://stripe.com)
2. سجّل حساب
3. خد:
   - `STRIPE_SECRET_KEY`
   - `STRIPE_PUBLISHABLE_KEY`

### ب) أنشئ Products في Stripe
- **Pro Plan** — $2/month → خد `price_id`
- **Business Plan** — $5/month → خد `price_id`

### ج) ضيف لـ `.env`:
```
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRO_PRICE_ID=price_xxx
STRIPE_BUSINESS_PRICE_ID=price_xxx
```

### د) كود الـ Checkout هنضيفه بعدين 🚀

---

## 📊 الخطوة 7: مراقبة الموقع

### Google Analytics
أضف في `<head>` للـ HTML:
```html
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXXXXX');
</script>
```

### UptimeRobot (مجاني)
- يفحص الموقع كل 5 دقائق
- يبعتلك إيميل لو الموقع وقع

---

## 🎯 خطة التسويق

### الأسبوع 1:
- ✅ انشر الموقع
- ✅ اعمل صفحات سوشيال (انستا، تيك توك، تويتر)
- ✅ صور 3 فيديوهات تعليمية بالعربي

### الأسبوع 2-4:
- 📱 محتوى يومي على تيك توك (هاشتاجات: #QR_Code #بصمة #مطاعم_مصر)
- 🤝 تواصل مع 50 مطعم/كافيه
- 🎁 عرض: شهر Pro مجاني لأول 100 مشترك

### الشهر 2:
- 📰 ابعت Press Release لمواقع تقنية
- 🤝 اربط مع influencers صغار
- 💰 تفعيل Stripe + قبول الدفع

---

## 💰 التوقعات المالية

### Scenario 1 (محافظ)
- 1000 مستخدم مجاني
- 50 مشترك Pro ($2) = **$100/شهر**
- 5 مشتركين Business ($5) = **$25/شهر**
- **إجمالي: $125/شهر = $1500/سنة**

### Scenario 2 (متوسط)
- 5000 مستخدم
- 250 Pro = $500/شهر
- 30 Business = $150/شهر
- **إجمالي: $650/شهر = $7800/سنة**

### Scenario 3 (طموح)
- 20,000 مستخدم
- 1000 Pro = $2000/شهر
- 150 Business = $750/شهر
- **إجمالي: $2750/شهر = $33,000/سنة** 🚀

---

## 📞 محتاج مساعدة؟

تواصل معايا في أي وقت! 💪

**صنع بـ ❤️ في مصر | بصمة © 2026**
