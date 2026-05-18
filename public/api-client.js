// ========================================
// بصمة - API Client (Frontend ↔ Backend)
// ========================================

// عدّل ده بعد النشر للـ URL الحقيقي
const API_URL = window.location.origin; // يستخدم نفس الـ URL تلقائياً

// ============= HELPER =============
async function api(endpoint, options = {}) {
  const token = localStorage.getItem('basma_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` }),
    ...options.headers
  };

  try {
    const res = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'حدث خطأ');
    return data;
  } catch (err) {
    console.error('API Error:', err);
    throw err;
  }
}

// ============= AUTH STATE =============
let currentUser = JSON.parse(localStorage.getItem('basma_user') || 'null');

function isLoggedIn() {
  return !!localStorage.getItem('basma_token');
}

function logout() {
  localStorage.removeItem('basma_token');
  localStorage.removeItem('basma_user');
  currentUser = null;
  updateAuthUI();
  showToast('تم تسجيل الخروج');
}

// ============= REGISTER =============
async function registerUser(email, password, name, phone) {
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, phone })
    });
    localStorage.setItem('basma_token', data.token);
    localStorage.setItem('basma_user', JSON.stringify(data.user));
    currentUser = data.user;
    showToast('تم التسجيل بنجاح! 🎉');
    closeAuthModal();
    updateAuthUI();
    return true;
  } catch (err) {
    showToast(err.message, true);
    return false;
  }
}

// ============= LOGIN =============
async function loginUser(email, password) {
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    localStorage.setItem('basma_token', data.token);
    localStorage.setItem('basma_user', JSON.stringify(data.user));
    currentUser = data.user;
    showToast('أهلاً بيك تاني! 👋');
    closeAuthModal();
    updateAuthUI();
    return true;
  } catch (err) {
    showToast(err.message, true);
    return false;
  }
}

// ============= GET PROFILE =============
async function fetchProfile() {
  if (!isLoggedIn()) return null;
  try {
    const data = await api('/api/auth/me');
    currentUser = data.user;
    localStorage.setItem('basma_user', JSON.stringify(data.user));
    return data;
  } catch (err) {
    if (err.message.includes('غير صالح')) logout();
    return null;
  }
}

// ============= SAVE QR TO BACKEND =============
async function saveQRToBackend(type, title, content, color, hasLogo, isDynamic, redirectUrl) {
  if (!isLoggedIn()) {
    // لو مش مسجل، احفظ في localStorage بس
    return null;
  }
  try {
    const data = await api('/api/qr', {
      method: 'POST',
      body: JSON.stringify({ type, title, content, color, hasLogo, isDynamic, redirectUrl })
    });
    return data.qr;
  } catch (err) {
    console.error('Save QR error:', err);
    return null;
  }
}

// ============= LIST USER QR CODES =============
async function fetchUserQRs(type = null) {
  if (!isLoggedIn()) return { codes: [], total: 0 };
  const query = type ? `?type=${type}` : '';
  return await api(`/api/qr${query}`);
}

// ============= DELETE QR =============
async function deleteQR(id) {
  return await api(`/api/qr/${id}`, { method: 'DELETE' });
}

// ============= GET ANALYTICS =============
async function fetchAnalytics(qrId) {
  return await api(`/api/qr/${qrId}/analytics`);
}

// ============= UPDATE DYNAMIC QR =============
async function updateDynamicQR(id, title, redirectUrl) {
  return await api(`/api/qr/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ title, redirectUrl })
  });
}

// ============= UI: AUTH MODAL =============
function showAuthModal(mode = 'login') {
  let modal = document.getElementById('auth-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'auth-modal';
    modal.className = 'modal-overlay';
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div class="modal-content" style="max-width:440px">
      <button class="modal-close" onclick="closeAuthModal()"><i class="fas fa-times"></i></button>
      <h2 style="margin-bottom:8px"><i class="fas fa-fingerprint" style="color:var(--accent)"></i> بصمة</h2>
      <p style="color:var(--text-muted);margin-bottom:24px">${mode === 'login' ? 'سجّل دخول لحفظ تاريخك' : 'سجّل حساب جديد - مجاناً'}</p>

      <div style="display:flex;gap:8px;margin-bottom:22px;background:rgba(0,0,0,.2);padding:5px;border-radius:12px">
        <button onclick="switchAuthMode('login')" style="flex:1;padding:10px;border-radius:9px;border:none;background:${mode === 'login' ? 'var(--accent)' : 'transparent'};color:${mode === 'login' ? 'white' : 'var(--text-muted)'};font-family:'Cairo',sans-serif;font-weight:700;cursor:pointer">تسجيل دخول</button>
        <button onclick="switchAuthMode('register')" style="flex:1;padding:10px;border-radius:9px;border:none;background:${mode === 'register' ? 'var(--accent)' : 'transparent'};color:${mode === 'register' ? 'white' : 'var(--text-muted)'};font-family:'Cairo',sans-serif;font-weight:700;cursor:pointer">حساب جديد</button>
      </div>

      <form id="auth-form" onsubmit="handleAuthSubmit(event, '${mode}')">
        ${mode === 'register' ? `
          <div class="input-group" style="margin-bottom:14px">
            <label>الاسم الكامل</label>
            <input type="text" id="auth-name" required placeholder="أحمد محمد">
          </div>
          <div class="input-group" style="margin-bottom:14px">
            <label>رقم الهاتف (اختياري)</label>
            <input type="tel" id="auth-phone" placeholder="+20 100 000 0000">
          </div>
        ` : ''}
        <div class="input-group" style="margin-bottom:14px">
          <label>البريد الإلكتروني</label>
          <input type="email" id="auth-email" required placeholder="example@email.com">
        </div>
        <div class="input-group" style="margin-bottom:20px">
          <label>كلمة المرور</label>
          <input type="password" id="auth-password" required placeholder="6 حروف على الأقل" minlength="6">
        </div>
        <button type="submit" class="generate-btn">
          <i class="fas fa-${mode === 'login' ? 'sign-in-alt' : 'user-plus'}"></i>
          ${mode === 'login' ? 'تسجيل دخول' : 'إنشاء حساب'}
        </button>
      </form>
    </div>
  `;
  modal.classList.add('show');
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (modal) modal.classList.remove('show');
}

function switchAuthMode(mode) {
  showAuthModal(mode);
}

async function handleAuthSubmit(e, mode) {
  e.preventDefault();
  const email = document.getElementById('auth-email').value;
  const password = document.getElementById('auth-password').value;

  if (mode === 'register') {
    const name = document.getElementById('auth-name').value;
    const phone = document.getElementById('auth-phone').value;
    await registerUser(email, password, name, phone);
  } else {
    await loginUser(email, password);
  }
}

// ============= UPDATE AUTH UI =============
function updateAuthUI() {
  const headerRight = document.querySelector('.header-right');
  if (!headerRight) return;

  // إزالة زرار الدخول القديم لو موجود
  const existingAuth = document.getElementById('auth-btn');
  if (existingAuth) existingAuth.remove();

  if (isLoggedIn() && currentUser) {
    // المستخدم مسجل دخول
    const btn = document.createElement('div');
    btn.id = 'auth-btn';
    btn.style.cssText = 'display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.06);padding:6px 14px 6px 8px;border-radius:20px;cursor:pointer;border:1px solid rgba(255,255,255,.1)';
    btn.onclick = showUserMenu;
    btn.innerHTML = `
      <div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--gold));display:flex;align-items:center;justify-content:center;color:white;font-weight:800;font-size:.85rem">
        ${currentUser.name ? currentUser.name.charAt(0).toUpperCase() : '?'}
      </div>
      <span style="font-size:.85rem;font-weight:600">${currentUser.name}</span>
      ${currentUser.plan !== 'free' ? `<span style="background:linear-gradient(135deg,var(--gold),#e67e22);color:#1a1a2e;padding:2px 8px;border-radius:10px;font-size:.7rem;font-weight:800">${currentUser.plan.toUpperCase()}</span>` : ''}
    `;
    headerRight.insertBefore(btn, headerRight.firstChild);
  } else {
    // غير مسجل
    const btn = document.createElement('button');
    btn.id = 'auth-btn';
    btn.className = 'scroll-tools-btn';
    btn.onclick = () => showAuthModal('login');
    btn.innerHTML = '<i class="fas fa-user"></i> دخول';
    headerRight.insertBefore(btn, headerRight.firstChild);
  }
}

// ============= USER MENU =============
function showUserMenu() {
  let menu = document.getElementById('user-menu');
  if (menu) { menu.remove(); return; }

  menu = document.createElement('div');
  menu.id = 'user-menu';
  menu.style.cssText = 'position:fixed;top:75px;left:30px;background:var(--secondary);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:8px;min-width:220px;z-index:999;box-shadow:0 20px 50px rgba(0,0,0,.5)';

  menu.innerHTML = `
    <div style="padding:14px;border-bottom:1px solid rgba(255,255,255,.08)">
      <div style="font-weight:800;font-size:.95rem">${currentUser.name}</div>
      <div style="color:var(--text-muted);font-size:.8rem;margin-top:2px">${currentUser.email}</div>
    </div>
    <div style="padding:14px;border-bottom:1px solid rgba(255,255,255,.08)">
      <div style="display:flex;justify-content:space-between;font-size:.85rem;margin-bottom:6px">
        <span style="color:var(--text-muted)">النقاط:</span>
        <strong style="color:var(--gold)">${currentUser.points || 0}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:.85rem">
        <span style="color:var(--text-muted)">الخطة:</span>
        <strong style="color:var(--accent)">${currentUser.plan || 'free'}</strong>
      </div>
    </div>
    <button onclick="document.getElementById('user-menu').remove();showTool('history')" style="width:100%;padding:11px 14px;background:transparent;border:none;color:var(--text);font-family:'Cairo',sans-serif;text-align:right;cursor:pointer;border-radius:8px;font-size:.88rem" onmouseover="this.style.background='rgba(255,255,255,.06)'" onmouseout="this.style.background='transparent'">
      <i class="fas fa-history" style="color:#c864c8;width:20px"></i> تاريخي (Cloud)
    </button>
    <button onclick="document.getElementById('user-menu').remove();scrollToSection('pricing')" style="width:100%;padding:11px 14px;background:transparent;border:none;color:var(--text);font-family:'Cairo',sans-serif;text-align:right;cursor:pointer;border-radius:8px;font-size:.88rem" onmouseover="this.style.background='rgba(255,255,255,.06)'" onmouseout="this.style.background='transparent'">
      <i class="fas fa-crown" style="color:var(--gold);width:20px"></i> ترقية الخطة
    </button>
    <button onclick="document.getElementById('user-menu').remove();logout()" style="width:100%;padding:11px 14px;background:transparent;border:none;color:var(--accent);font-family:'Cairo',sans-serif;text-align:right;cursor:pointer;border-radius:8px;font-size:.88rem" onmouseover="this.style.background='rgba(233,69,96,.1)'" onmouseout="this.style.background='transparent'">
      <i class="fas fa-sign-out-alt" style="width:20px"></i> تسجيل خروج
    </button>
  `;
  document.body.appendChild(menu);

  // أغلق المنيو لما تضغط براه
  setTimeout(() => {
    document.addEventListener('click', closeMenuOnOutsideClick);
  }, 100);
}

function closeMenuOnOutsideClick(e) {
  const menu = document.getElementById('user-menu');
  if (menu && !menu.contains(e.target) && e.target.id !== 'auth-btn') {
    menu.remove();
    document.removeEventListener('click', closeMenuOnOutsideClick);
  }
}

// ============= INITIALIZE =============
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    updateAuthUI();
    if (isLoggedIn()) fetchProfile();
  }, 100);
});

// ============================================
// HOSTED TOOLS (Interactive Menu, BioCard, etc)
// ============================================

async function saveHostedTool(type, title, data) {
  if (!isLoggedIn()) {
    showToast('لازم تسجل دخول لحفظ الأداة على Cloud!', true);
    setTimeout(() => showAuthModal('register'), 600);
    return null;
  }

  try {
    const response = await api('/api/tools', {
      method: 'POST',
      body: JSON.stringify({ type, title, data })
    });
    showToast('✅ تم الحفظ على Cloud! الرابط شغال للأبد');
    return response.tool;
  } catch (err) {
    if (err.message.includes('upgrade')) {
      showToast('وصلت للحد المجاني! اشترك Pro للحصول على عدد غير محدود', true);
      setTimeout(() => scrollToSection('pricing'), 800);
    } else {
      showToast(err.message, true);
    }
    return null;
  }
}

async function fetchMyHostedTools(type = null) {
  if (!isLoggedIn()) return { tools: [] };
  const query = type ? `?type=${type}` : '';
  return await api(`/api/tools${query}`);
}

async function deleteHostedTool(id) {
  return await api(`/api/tools/${id}`, { method: 'DELETE' });
}

// ============================================
// PAYMENT REQUESTS
// ============================================

async function submitPaymentRequest(plan, amount, paymentMethod, transactionRef) {
  const userEmail = currentUser ? currentUser.email : prompt('اكتب بريدك الإلكتروني:');
  const userName = currentUser ? currentUser.name : prompt('اكتب اسمك:');

  if (!userEmail) {
    showToast('البريد الإلكتروني مطلوب!', true);
    return null;
  }

  try {
    const response = await api('/api/payment/request', {
      method: 'POST',
      body: JSON.stringify({
        email: userEmail,
        name: userName,
        phone: currentUser?.phone || null,
        plan,
        amount,
        paymentMethod,
        transactionRef,
        userId: currentUser?.id || null
      })
    });
    return response;
  } catch (err) {
    showToast(err.message, true);
    return null;
  }
}

// ============================================
// LOAD CLOUD HISTORY (للمستخدمين المسجلين)
// ============================================

async function loadCloudHistory() {
  if (!isLoggedIn()) return;

  try {
    const [qrs, tools] = await Promise.all([
      api('/api/qr?limit=50').catch(() => ({ codes: [] })),
      api('/api/tools?limit=50').catch(() => ({ tools: [] }))
    ]);
    return { qrs: qrs.codes, tools: tools.tools };
  } catch (err) {
    console.error('Load history error:', err);
    return { qrs: [], tools: [] };
  }
}
