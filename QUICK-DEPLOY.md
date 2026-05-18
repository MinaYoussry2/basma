# 🚀 دليل النشر السريع — بصمة

## ✅ كل حاجة جاهزة!

الكود فيه:
- ✅ Backend كامل (Node.js + Express)
- ✅ Database (SQLite + 10 جداول)
- ✅ Frontend (22 أداة)
- ✅ Admin Dashboard
- ✅ نظام دفع يدوي (InstaPay/فودافون/إلخ)
- ✅ **PayMob جاهز** (محتاج بس API Keys)

---

## 📋 خطوات النشر بالترتيب

### 1️⃣ سجّل في PayMob (قبل أي حاجة)

روح [paymob.com](https://paymob.com) واعمل حساب.

**المطلوب:**
- بطاقة رقم قومي
- صورة شخصية
- رقم حساب بنكي
- إيميل + رقم هاتف

**المدة:** 2-7 أيام للمراجعة

بعد التفعيل، خد من Dashboard:
- 🔑 `API_KEY` (Settings → API Keys)
- 🔢 `INTEGRATION_ID` (Settings → Integrations)
- 🪟 `IFRAME_ID` (Settings → iFrames)
- 🔐 `HMAC` (Settings → Account Info)

---

### 2️⃣ ارفع الكود على GitHub

```bash
cd basma-backend
git init
git add .
git commit -m "Initial commit"
```

روح [github.com](https://github.com) → New Repository → اسمه `basma`

```bash
git remote add origin https://github.com/YOUR_USERNAME/basma.git
git branch -M main
git push -u origin main
```

---

### 3️⃣ انشر على Railway

روح [railway.app](https://railway.app) → سجّل بـ GitHub

1. اضغط **"New Project"**
2. اختار **"Deploy from GitHub repo"**
3. اختار `basma`
4. Railway هيشتغل أوتوماتيك

**خد الـ URL:** هيكون زي `https://basma-production.up.railway.app`

---

### 4️⃣ اضبط Environment Variables في Railway

في Railway → Settings → Variables → أضف:

```
PORT=3000
NODE_ENV=production
DB_PATH=./database/basma.db
JWT_SECRET=اكتب_أي_كلام_عشوائي_طويل_جدا_هنا
JWT_EXPIRES_IN=30d
ALLOWED_ORIGINS=https://basma-production.up.railway.app
SITE_URL=https://basma-production.up.railway.app
ADMIN_EMAIL=your-email@example.com

# PayMob (لما تاخدهم)
PAYMOB_API_KEY=ضع_القيمة_هنا
PAYMOB_INTEGRATION_ID=ضع_القيمة_هنا
PAYMOB_IFRAME_ID=ضع_القيمة_هنا
PAYMOB_HMAC=ضع_القيمة_هنا
```

---

### 5️⃣ اضبط PayMob Webhook

في PayMob Dashboard → Settings → Webhooks:

أضف URL:
```
https://basma-production.up.railway.app/api/paymob/webhook
```

ده عشان PayMob يبعت تأكيد الدفع تلقائياً.

---

### 6️⃣ أنشئ حساب Admin

في Railway → Terminal:

```bash
npm run create-admin
```

ادخل:
- البريد: `admin@basma.app`
- كلمة المرور: `أي_كلمة_قوية`
- الاسم: `Admin`

---

### 7️⃣ اضبط أرقامك في الكود

افتح `public/index.html` وابحث عن:

| قديم | غيره لـ |
|------|---------|
| `201000000000` | رقم واتساب بتاعك |
| `basma@instapay` | الـ IPA الحقيقي |
| `01000000000` | فودافون كاش بتاعك |
| `01100000000` | اتصالات بتاعك |
| `01200000000` | أورانج بتاعك |
| `1234567890123456` | حسابك البنكي |

**بعد التعديل:**
```bash
git add .
git commit -m "Update payment info"
git push
```

Railway هيعيد النشر تلقائياً.

---

### 8️⃣ Domain خاص (اختياري)

روح [namecheap.com](https://namecheap.com) أو [godaddy.com](https://godaddy.com):

- اشتري domain (مثلاً `basma.app`) - حوالي $10/سنة
- في Railway: Settings → Networking → Custom Domain
- ضيف `basma.app`
- روح موقع الـ domain → DNS → ضيف CNAME:
  ```
  basma.app → CNAME → basma-production.up.railway.app
  ```

---

## 🎉 خلاص! الموقع شغّال

### الروابط:
- 🏠 **الموقع:** `https://YOUR_DOMAIN`
- 👨‍💼 **Admin:** `https://YOUR_DOMAIN/admin.html`
- 📊 **API Docs:** `https://YOUR_DOMAIN/api/v1/docs`

---

## 💰 إزاي الفلوس بتيجي؟

### مع الدفع اليدوي (InstaPay/فودافون):
1. الزبون يدفعك مباشرة على رقمك
2. يبعتلك إيصال على واتساب
3. أنت تفعّل الحساب من Admin Dashboard

### مع PayMob (الفيزا):
1. الزبون يدفع بالفيزا
2. الفلوس بتيجي على حساب PayMob بتاعك
3. الاشتراك يتفعّل **تلقائياً**
4. PayMob يحوّل الفلوس لحسابك البنكي كل أسبوع/شهر

---

## 🆘 لو حصل مشكلة

### الـ Database مسحت بعد إعادة تشغيل Railway؟

لازم تضيف Volume في Railway:
1. Railway → Settings → Volumes
2. New Volume
3. Mount Path: `/app/database`
4. Save

ده هيخلي الـ database محفوظة دائماً.

---

## 📞 الدعم

لو في أي مشكلة، ابعتلي على واتساب 💪

**صنع بـ ❤️ في مصر | بصمة © 2026**
