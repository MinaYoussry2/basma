// ========================================
// Public Tool Renderer (/t/:slug)
// ========================================

const express = require('express');
const db = require('../database/db');

const router = express.Router();

// ============= RENDER HOSTED TOOL =============
router.get('/t/:slug', (req, res) => {
  const tool = db.prepare('SELECT * FROM hosted_tools WHERE slug = ? AND is_active = 1').get(req.params.slug);

  if (!tool) {
    return res.status(404).send(getErrorPage('الأداة مش موجودة', 'ممكن تكون اتحذفت أو معطلة'));
  }

  // زيادة عدد المشاهدات
  db.prepare('UPDATE hosted_tools SET views = views + 1 WHERE id = ?').run(tool.id);

  const data = JSON.parse(tool.data);
  let html = '';

  switch (tool.type) {
    case 'imenu':
      html = renderInteractiveMenu(tool, data);
      break;
    case 'biocard':
      html = renderBioCard(tool, data);
      break;
    case 'landing':
      html = renderLandingPage(tool, data);
      break;
    default:
      html = getErrorPage('نوع غير معروف', '');
  }

  res.send(html);
});

// ============= API لتسجيل clicks/orders =============
router.post('/t/:slug/track', express.json(), (req, res) => {
  const { event } = req.body;
  const tool = db.prepare('SELECT id FROM hosted_tools WHERE slug = ?').get(req.params.slug);
  if (!tool) return res.status(404).json({ error: 'not found' });

  if (event === 'click') {
    db.prepare('UPDATE hosted_tools SET clicks = clicks + 1 WHERE id = ?').run(tool.id);
  } else if (event === 'order') {
    db.prepare('UPDATE hosted_tools SET orders = orders + 1 WHERE id = ?').run(tool.id);
  }
  res.json({ success: true });
});

// ============= HTML RENDERERS =============

function renderInteractiveMenu(tool, data) {
  const { name, whatsapp, address, items, currency, minOrder } = data;
  const itemsJson = JSON.stringify(items);

  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(name)} | بصمة</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Cairo',sans-serif;background:linear-gradient(135deg,#fff8f0,#ffe4cc);min-height:100vh;padding:20px}
.container{max-width:500px;margin:0 auto}
.header{background:linear-gradient(135deg,#ff6b35,#d63b00);color:white;padding:25px;border-radius:20px;text-align:center;margin-bottom:20px;box-shadow:0 10px 30px rgba(255,107,53,.3)}
.header h1{font-size:1.8rem;font-weight:900;margin-bottom:5px}
.header p{opacity:.9;font-size:.9rem}
.item{background:white;border-radius:14px;padding:15px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 4px 15px rgba(0,0,0,.08)}
.item-info{flex:1}
.item-name{font-weight:700;color:#333;font-size:1rem;margin-bottom:4px}
.item-price{color:#ff6b35;font-weight:900;font-size:1.1rem}
.item-controls{display:flex;align-items:center;gap:8px}
.qty-btn{width:32px;height:32px;border-radius:50%;border:none;background:#ff6b35;color:white;font-weight:900;font-size:1.1rem;cursor:pointer;display:flex;align-items:center;justify-content:center}
.qty-btn:disabled{background:#ccc;cursor:not-allowed}
.qty{font-weight:700;min-width:24px;text-align:center;color:#333}
.cart{position:fixed;bottom:20px;left:20px;right:20px;max-width:460px;margin:0 auto;background:linear-gradient(135deg,#25D366,#128C7E);color:white;padding:18px;border-radius:18px;box-shadow:0 10px 40px rgba(37,211,102,.4);display:none;cursor:pointer;text-align:center;font-weight:800}
.cart.show{display:block;animation:slideUp .4s}
@keyframes slideUp{from{transform:translateY(100px);opacity:0}to{transform:translateY(0);opacity:1}}
.total{font-size:1.3rem;margin-bottom:4px}
.footer{text-align:center;color:#999;font-size:.8rem;margin:30px 0 100px;padding:15px;background:white;border-radius:12px}
.footer a{color:#ff6b35;text-decoration:none;font-weight:700}
</style></head><body>
<div class="container">
<div class="header">
<h1>🍽️ ${escapeHtml(name)}</h1>
${address ? `<p>📍 ${escapeHtml(address)}</p>` : ''}
<p style="margin-top:6px;font-size:.85rem">أضف من اللي يعجبك واطلب! 👇</p>
</div>
<div id="items">
${items.map((it, i) => `
<div class="item">
<div class="item-info">
<div class="item-name">${escapeHtml(it.name)}</div>
<div class="item-price">${it.price} ${escapeHtml(currency)}</div>
</div>
<div class="item-controls">
<button class="qty-btn" onclick="dec(${i})" id="dec${i}" disabled>-</button>
<span class="qty" id="qty${i}">0</span>
<button class="qty-btn" onclick="inc(${i})">+</button>
</div>
</div>`).join('')}
</div>
<div class="footer">صنع على <a href="/" target="_blank">بصمة ❤️</a></div>
</div>
<div class="cart" id="cart" onclick="sendOrder()">
<div class="total" id="total">0 ${escapeHtml(currency)}</div>
<div>📲 اطلب الآن على واتساب</div>
</div>
<script>
const items=${itemsJson};
const wa='${whatsapp}';
const currency='${escapeHtml(currency)}';
const minOrder=${minOrder || 0};
const restaurant='${escapeHtml(name)}';
const qty=items.map(()=>0);
function inc(i){qty[i]++;update(i)}
function dec(i){if(qty[i]>0){qty[i]--;update(i)}}
function update(i){
  document.getElementById('qty'+i).textContent=qty[i];
  document.getElementById('dec'+i).disabled=qty[i]===0;
  let total=0;qty.forEach((q,j)=>total+=q*items[j].price);
  document.getElementById('total').textContent=total+' '+currency;
  document.getElementById('cart').classList.toggle('show',total>0);
}
function sendOrder(){
  let total=0,msg='*طلب جديد من '+restaurant+'* 🍽️%0A%0A';
  qty.forEach((q,i)=>{if(q>0){total+=q*items[i].price;msg+=q+'x '+items[i].name+' - '+(q*items[i].price)+' '+currency+'%0A'}});
  if(total<minOrder){alert('الحد الأدنى للطلب '+minOrder+' '+currency);return}
  msg+='%0A*الإجمالي: '+total+' '+currency+'*%0A%0Aاسمي:%0Aعنواني:%0Aرقمي:';
  fetch('/t/${tool.slug}/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event:'order'})}).catch(()=>{});
  window.open('https://wa.me/'+wa+'?text='+msg);
}
</script></body></html>`;
}

function renderBioCard(tool, data) {
  const { name, title, about, photo, links, theme } = data;
  const themes = {
    red: { bg: 'linear-gradient(135deg,#e94560,#c0392b)', btn: '#e94560' },
    gold: { bg: 'linear-gradient(135deg,#f5a623,#e67e22)', btn: '#f5a623' },
    green: { bg: 'linear-gradient(135deg,#00d9a5,#00a67a)', btn: '#00d9a5' },
    purple: { bg: 'linear-gradient(135deg,#a855f7,#6c3483)', btn: '#a855f7' },
    blue: { bg: 'linear-gradient(135deg,#4a90e2,#2c5aa0)', btn: '#4a90e2' },
    dark: { bg: 'linear-gradient(135deg,#1a1a2e,#16213e)', btn: '#e94560' }
  };
  const t = themes[theme] || themes.red;

  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(name)} | بصمة</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Cairo',sans-serif;background:${t.bg};min-height:100vh;padding:40px 20px;display:flex;align-items:center;justify-content:center}
.card{background:white;border-radius:24px;padding:30px 25px;max-width:380px;width:100%;text-align:center;box-shadow:0 30px 60px rgba(0,0,0,.3)}
.photo{width:110px;height:110px;border-radius:50%;background:${t.bg};margin:0 auto 14px;background-size:cover;background-position:center;border:4px solid white;box-shadow:0 8px 25px rgba(0,0,0,.15)}
${photo ? `.photo{background-image:url('${escapeHtml(photo)}')}` : '.photo::after{content:"👤";font-size:3.5rem;display:flex;align-items:center;justify-content:center;height:100%}'}
h1{font-size:1.6rem;color:#1a1a2e;margin-bottom:4px;font-weight:900}
.title{color:#888;font-size:.92rem;margin-bottom:12px}
.about{color:#555;font-size:.88rem;margin-bottom:22px;line-height:1.7}
.link{display:block;background:${t.btn};color:white;padding:14px 20px;border-radius:14px;text-decoration:none;font-weight:700;margin-bottom:10px;transition:.3s;font-size:.95rem}
.link:hover{transform:translateY(-2px);box-shadow:0 10px 25px rgba(0,0,0,.15)}
.footer{margin-top:22px;font-size:.75rem;color:#aaa}
.footer a{color:${t.btn};text-decoration:none}
</style></head><body>
<div class="card">
<div class="photo"></div>
<h1>${escapeHtml(name)}</h1>
${title ? `<div class="title">${escapeHtml(title)}</div>` : ''}
${about ? `<div class="about">${escapeHtml(about)}</div>` : ''}
${(links || []).map(l => `<a href="${escapeAttr(l.url)}" class="link" target="_blank" onclick="track()">${escapeHtml(l.name)}</a>`).join('')}
<div class="footer">صنع على <a href="/" target="_blank">بصمة ✨</a></div>
</div>
<script>
function track(){fetch('/t/${tool.slug}/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event:'click'})}).catch(()=>{})}
</script></body></html>`;
}

function renderLandingPage(tool, data) {
  const { title, desc, cta, url } = data;
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${escapeHtml(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Cairo',sans-serif;background:linear-gradient(135deg,#1a1a2e,#16213e);color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:40px 20px;text-align:center}
.box{max-width:500px}
h1{font-size:2.5rem;margin-bottom:20px;background:linear-gradient(135deg,#e94560,#f5a623);-webkit-background-clip:text;-webkit-text-fill-color:transparent;font-weight:900}
p{font-size:1.1rem;color:#a0a0a0;margin-bottom:30px;line-height:1.8}
.btn{display:inline-block;padding:16px 40px;background:linear-gradient(135deg,#e94560,#f5a623);color:white;text-decoration:none;border-radius:14px;font-weight:800;font-size:1.05rem;box-shadow:0 10px 30px rgba(233,69,96,.4)}
</style></head><body>
<div class="box">
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(desc)}</p>
<a href="${escapeAttr(url)}" class="btn" onclick="track()">${escapeHtml(cta)}</a>
</div>
<script>
function track(){fetch('/t/${tool.slug}/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event:'click'})}).catch(()=>{})}
</script></body></html>`;
}

function getErrorPage(title, msg) {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${title}</title>
<style>body{font-family:Arial;text-align:center;padding:60px;background:#1a1a2e;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column}
h1{font-size:2.5rem;margin-bottom:14px}p{color:#aaa}a{color:#e94560;margin-top:20px;display:inline-block;text-decoration:none;border:1px solid #e94560;padding:10px 24px;border-radius:10px}</style>
</head><body><h1>🚫 ${title}</h1><p>${msg}</p><a href="/">العودة لبصمة</a></body></html>`;
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function escapeAttr(text) {
  if (!text) return '';
  return String(text).replace(/"/g, '&quot;');
}

module.exports = router;
