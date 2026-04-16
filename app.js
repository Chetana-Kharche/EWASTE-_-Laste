// ══════════════════════════════════════════════════
//  EcoTrack — app.js  (Enhanced v2)
//  Features: JWT Auth, secure login/register,
//  recycling center details, delete requests,
//  status update, eco impact, profile page, toasts
// ══════════════════════════════════════════════════

// ── Auth Token Storage ───────────────────────────
const AUTH_KEY = 'ecotrack_token';
const USER_KEY = 'ecotrack_user';

function getToken()    { return localStorage.getItem(AUTH_KEY); }
function getUser()     { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; } }
function setAuth(token, user) {
  localStorage.setItem(AUTH_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}
function clearAuth()   { localStorage.removeItem(AUTH_KEY); localStorage.removeItem(USER_KEY); }

// ── Authenticated Fetch Helper ───────────────────
async function authFetch(url, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  return fetch(url, { ...options, headers });
}

// ── Toast Notifications ──────────────────────────
function showToast(message, type = 'success', duration = 3500) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  toast.innerHTML = `<span>${icons[type] || '📢'}</span> ${message}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);

  toast.onclick = () => toast.remove();
}

// ── Page Router ──────────────────────────────────
function goTo(pageId) {
  // Auth guard — redirect to login if not authenticated (except login page)
  if (pageId !== 'login' && !getToken()) {
    goTo('login');
    return;
  }

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('page-' + pageId);
  if (target) {
    target.classList.add('active');
    window.scrollTo(0, 0);
  }

  // Page-specific init
  if (pageId === 'dashboard') initDashboard();
  if (pageId === 'report')    initReportCharts();
  if (pageId === 'collection') loadRequests();
  if (pageId === 'recycling')  loadCenters();
  if (pageId === 'profile')    loadProfile();
}

// ── Auth Tab Switch ───────────────────────────────
function switchAuthTab(tab) {
  document.getElementById('form-login').style.display    = tab === 'login'    ? 'block' : 'none';
  document.getElementById('form-register').style.display = tab === 'register' ? 'block' : 'none';
  document.getElementById('tab-login').classList.toggle('active',    tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
  clearAuthErrors();
}

function clearAuthErrors() {
  ['login-error', 'reg-error'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.style.display = 'none'; el.textContent = ''; el.classList.remove('show'); }
  });
}

function showAuthError(elId, msg) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  el.classList.remove('show');
  void el.offsetWidth; // trigger reflow for animation
  el.classList.add('show');
}

// ── Toggle Password Visibility ────────────────────
function togglePw(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  input.type = input.type === 'password' ? 'text' : 'password';
  btn.textContent = input.type === 'password' ? '👁' : '🙈';
}

// ── LOGIN ────────────────────────────────────────
async function doLogin() {
  const email    = document.getElementById('login-email')?.value.trim();
  const password = document.getElementById('login-password')?.value;
  const btn      = document.getElementById('login-btn');
  const btnText  = document.getElementById('login-btn-text');

  clearAuthErrors();

  if (!email)    { showAuthError('login-error', '📧 Please enter your email address.'); return; }
  if (!password) { showAuthError('login-error', '🔑 Please enter your password.'); return; }

  btn.disabled = true;
  btnText.textContent = 'Signing in…';

  try {
    const res  = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (res.ok) {
      setAuth(data.token, data.user);
      // Remember me
      if (document.getElementById('remember-me')?.checked) {
        localStorage.setItem('ecotrack_remember', email);
      }
      showToast(`Welcome back, ${data.user.name}! 🌿`, 'success');
      goTo('dashboard');
    } else {
      showAuthError('login-error', '⛔ ' + data.error);
    }
  } catch (err) {
    showAuthError('login-error', '🔌 Cannot reach server. Is server.js running on port 3000?');
    console.error(err);
  } finally {
    btn.disabled = false;
    btnText.textContent = 'Sign In →';
  }
}

// ── REGISTER ─────────────────────────────────────
async function doRegister() {
  const name     = document.getElementById('reg-name')?.value.trim();
  const email    = document.getElementById('reg-email')?.value.trim();
  const password = document.getElementById('reg-password')?.value;
  const confirm  = document.getElementById('reg-confirm')?.value;
  const btn      = document.getElementById('reg-btn');
  const btnText  = document.getElementById('reg-btn-text');

  clearAuthErrors();

  if (!name)               { showAuthError('reg-error', '👤 Please enter your full name.'); return; }
  if (!email)              { showAuthError('reg-error', '📧 Please enter your email.'); return; }
  if (!password)           { showAuthError('reg-error', '🔑 Please create a password.'); return; }
  if (password.length < 6) { showAuthError('reg-error', '🔒 Password must be at least 6 characters.'); return; }
  if (password !== confirm) { showAuthError('reg-error', '❌ Passwords do not match.'); return; }

  btn.disabled = true;
  btnText.textContent = 'Creating account…';

  try {
    const res  = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });

    const data = await res.json();

    if (res.ok) {
      setAuth(data.token, data.user);
      showToast(`Account created! Welcome, ${data.user.name}! 🌱`, 'success');
      goTo('dashboard');
    } else {
      showAuthError('reg-error', '⛔ ' + data.error);
    }
  } catch (err) {
    showAuthError('reg-error', '🔌 Cannot reach server. Is server.js running on port 3000?');
    console.error(err);
  } finally {
    btn.disabled = false;
    btnText.textContent = 'Create Account →';
  }
}

// ── LOGOUT ────────────────────────────────────────
function doLogout() {
  clearAuth();
  // Close any menus
  document.getElementById('user-menu')?.classList.remove('open');
  showToast('Signed out successfully. See you soon! 👋', 'info');
  setTimeout(() => goTo('login'), 500);
}

// ── User Menu Toggle ──────────────────────────────
function toggleUserMenu() {
  document.getElementById('user-menu')?.classList.toggle('open');
}

// Close menu when clicking outside
document.addEventListener('click', (e) => {
  const navUser = document.querySelector('.nav-user');
  if (navUser && !navUser.contains(e.target)) {
    document.getElementById('user-menu')?.classList.remove('open');
  }
});

// ── Update Navbar with User Info ──────────────────
function updateNavbar() {
  const user = getUser();
  if (!user) return;

  const avatar   = document.getElementById('nav-avatar');
  const username = document.getElementById('nav-username');

  if (avatar)   avatar.textContent = user.name ? user.name[0].toUpperCase() : '?';
  if (username) username.textContent = user.name?.split(' ')[0] || 'User';
}

// ══════════════════════════════════════════════════
//  DASHBOARD
// ══════════════════════════════════════════════════

async function initDashboard() {
  updateNavbar();

  const user = getUser();
  if (!user) return;

  // Update hero
  const greet = document.getElementById('dash-greeting');
  const date  = document.getElementById('dash-date');
  if (greet) greet.textContent = `Welcome back, ${user.name?.split(' ')[0]} 👋`;
  if (date)  date.textContent  = 'Here\'s your eco-impact overview — ' + new Date().toLocaleDateString('en-IN', { weekday:'long', day:'2-digit', month:'long', year:'numeric' });

  // Fetch fresh user data
  try {
    const res  = await authFetch('/api/auth/me');
    if (res.ok) {
      const fresh = await res.json();
      // Update stored user
      setAuth(getToken(), { ...user, ...fresh });
      updateDashStats(fresh);
      return;
    }
  } catch {}

  // Fallback to stored data
  updateDashStats(user);

  // Load recent activity
  loadRecentActivity();
}

function updateDashStats(user) {
  const pts = user.ecoPoints || 0;
  const co2 = (user.co2Saved || 0).toFixed(1);
  const items = user.totalItems || 0;

  // Hero badge
  const heroPts = document.getElementById('hero-eco-pts');
  if (heroPts) heroPts.textContent = pts;

  // Stat cards
  setText('stat-collected', items);
  setText('stat-co2', co2 + ' kg');
  setText('stat-points', pts);

  // Requests count — fetch from API
  authFetch('/api/requests').then(r => r.json()).then(data => {
    setText('stat-requests', Array.isArray(data) ? data.length : '—');
    const pending = Array.isArray(data) ? data.filter(r => r.status === 'pending').length : 0;
    setText('stat-pending-d', `${pending} pending`);
  }).catch(() => {});

  setText('stat-collected-d', items > 0 ? `↑ Total recycled` : 'Submit your first item!');

  // Impact calculations
  const co2Num = parseFloat(co2);
  setText('impact-trees',  (co2Num / 0.02).toFixed(0));
  setText('impact-energy', (co2Num * 5).toFixed(0));
  setText('impact-water',  (co2Num * 2000).toFixed(0));

  const rank = pts >= 500 ? '🌲 Forest Guardian' : pts >= 200 ? '🌿 Eco Hero' : pts >= 50 ? '🌱 Seedling' : '🪴 Starter';
  setText('impact-rank', rank);

  // Update profile badge too
  const heroEcoPts = document.getElementById('hero-eco-pts');
  if (heroEcoPts) heroEcoPts.textContent = pts;
}

async function loadRecentActivity() {
  const container = document.getElementById('recent-activity-list');
  if (!container) return;

  try {
    const res  = await authFetch('/api/recent-activity');
    const data = await res.json();

    if (!data.length) {
      container.innerHTML = '<div class="activity-loading">No activity yet. Submit your first e-waste! 🌱</div>';
      return;
    }

    container.innerHTML = data.map(item => `
      <div class="activity-item">
        <div class="activity-dot ${item.status}"></div>
        <div class="activity-text">
          <div class="activity-title">${item.quantity} × ${item.deviceType}</div>
          <div class="activity-sub">📍 ${item.location} · ${capitalize(item.status)}</div>
        </div>
        <div class="activity-time">${timeAgo(item.createdAt)}</div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = '<div class="activity-loading" style="color:#e05252">Could not load activity</div>';
  }
}

// ══════════════════════════════════════════════════
//  COLLECTION REQUESTS
// ══════════════════════════════════════════════════

let allRequests = [];

async function loadRequests() {
  const tbody = document.getElementById('requests-tbody');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="table-loading">Loading requests…</td></tr>`;

  try {
    const res  = await authFetch('/api/requests');
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to load');
    }
    allRequests = await res.json();
    renderRequestsTable(allRequests);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" class="table-loading" style="color:#e05252">
      ⚠️ ${err.message || 'Failed to load. Is server.js running?'}
    </td></tr>`;
    console.error(err);
  }
}

function renderRequestsTable(data) {
  const tbody = document.getElementById('requests-tbody');
  const count = document.getElementById('req-count');
  if (!tbody) return;

  if (count) count.textContent = `(${data.length})`;

  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="table-loading">No requests found. <a onclick="goTo('upload')" style="color:var(--green-mid);cursor:pointer;font-weight:600;">Submit your first one →</a></td></tr>`;
    return;
  }

  tbody.innerHTML = data.map(r => `
    <tr data-id="${r._id}">
      <td><strong style="font-family:'Syne',sans-serif;">#${r._id.toString().slice(-6).toUpperCase()}</strong></td>
      <td style="white-space:nowrap;">${formatDate(r.createdAt)}</td>
      <td>${r.quantity} × ${r.deviceType}${r.brand ? `<br><span style="color:var(--gray);font-size:12px;">${r.brand}</span>` : ''}</td>
      <td>📍 ${r.location}</td>
      <td>
        <select class="status-select" onchange="updateStatus('${r._id}', this.value)">
          ${['pending','transit','processing','complete','payment'].map(s =>
            `<option value="${s}" ${r.status === s ? 'selected' : ''}>${capitalize(s)}</option>`
          ).join('')}
        </select>
      </td>
      <td><span style="color:var(--green-mid);font-weight:700;">🏆 ${r.ecoPoints || 0}</span></td>
      <td>
        ${r.photoUrl
          ? `<a href="${r.photoUrl}" target="_blank" class="btn btn-ghost" style="padding:5px 10px;font-size:12px;">📷 View</a>`
          : `<span style="color:var(--gray);font-size:12px;">None</span>`}
      </td>
      <td>
        <button class="tbl-btn tbl-btn-delete" onclick="confirmDelete('${r._id}')">🗑️ Delete</button>
      </td>
    </tr>
  `).join('');
}

// ── Filter Requests ───────────────────────────────
function filterRequests(status, btn) {
  document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');

  const filtered = status === 'all' ? allRequests : allRequests.filter(r => r.status === status);
  renderRequestsTable(filtered);
}

function filterBySearch(query) {
  const q = query.toLowerCase();
  const filtered = allRequests.filter(r =>
    r.deviceType.toLowerCase().includes(q) ||
    r.location.toLowerCase().includes(q) ||
    (r.brand || '').toLowerCase().includes(q) ||
    r._id.toString().slice(-6).toLowerCase().includes(q)
  );
  renderRequestsTable(filtered);
}

// ── Update Status ─────────────────────────────────
async function updateStatus(id, status) {
  try {
    const res = await authFetch(`/api/requests/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });

    if (res.ok) {
      // Update local data
      const item = allRequests.find(r => r._id === id);
      if (item) item.status = status;
      showToast(`Status updated to "${capitalize(status)}"`, 'success');
    } else {
      const err = await res.json();
      showToast(err.error || 'Failed to update status', 'error');
    }
  } catch (err) {
    showToast('Failed to update. Check server connection.', 'error');
  }
}

// ── Delete Request ────────────────────────────────
let pendingDeleteId = null;

function confirmDelete(id) {
  pendingDeleteId = id;
  document.getElementById('delete-modal').classList.add('open');
  document.getElementById('confirm-delete-btn').onclick = () => doDelete(id);
}

function closeDeleteModal(e) {
  if (e && e.target !== document.getElementById('delete-modal')) return;
  document.getElementById('delete-modal').classList.remove('open');
  pendingDeleteId = null;
}

async function doDelete(id) {
  document.getElementById('delete-modal').classList.remove('open');

  try {
    const res = await authFetch(`/api/requests/${id}`, { method: 'DELETE' });
    if (res.ok) {
      allRequests = allRequests.filter(r => r._id !== id);
      renderRequestsTable(allRequests);
      showToast('Request deleted successfully', 'info');
    } else {
      const err = await res.json();
      showToast(err.error || 'Failed to delete', 'error');
    }
  } catch (err) {
    showToast('Failed to delete. Check server connection.', 'error');
  }
}

// ══════════════════════════════════════════════════
//  UPLOAD / SUBMIT
// ══════════════════════════════════════════════════

function handlePhotoSelect(input) {
  const file = input.files[0];
  if (!file) return;

  const preview = document.getElementById('photo-preview');
  const img     = document.getElementById('preview-img');

  const reader = new FileReader();
  reader.onload = (e) => {
    img.src = e.target.result;
    preview.style.display = 'block';
  };
  reader.readAsDataURL(file);
}

function removePhoto() {
  document.getElementById('photo-input').value = '';
  document.getElementById('photo-preview').style.display = 'none';
}

function updateEcoPreview() {
  const deviceType = document.getElementById('device-type')?.value || '';
  const quantity   = document.getElementById('quantity')?.value || '1';
  const qty        = parseInt(quantity) || 1;
  const type       = deviceType.toLowerCase();

  const impactMap = {
    laptop: { points:50, co2:0.5 }, phone: { points:20, co2:0.2 },
    battery: { points:15, co2:0.3 }, monitor: { points:40, co2:0.4 },
    desktop: { points:60, co2:0.6 }, tablet: { points:30, co2:0.3 },
    printer: { points:35, co2:0.35 }, default: { points:10, co2:0.1 },
  };

  const match = Object.keys(impactMap).find(k => type.includes(k)) || 'default';
  const base  = impactMap[match];

  setText('preview-pts', base.points * qty);
  setText('preview-co2', (base.co2 * qty).toFixed(2));
}

async function submitEwaste() {
  const deviceType = document.getElementById('device-type')?.value.trim();
  const brand      = document.getElementById('brand-model')?.value.trim();
  const quantity   = document.getElementById('quantity')?.value;
  const condition  = document.getElementById('condition')?.value;
  const location   = document.getElementById('location')?.value;
  const notes      = document.getElementById('notes')?.value.trim() || '';
  const photoInput = document.getElementById('photo-input');

  const successMsg = document.getElementById('success-msg');
  const errorMsg   = document.getElementById('error-msg');
  const submitBtn  = document.getElementById('submit-btn');

  if (successMsg) successMsg.style.display = 'none';
  if (errorMsg)   errorMsg.style.display   = 'none';

  if (!deviceType) { showFormError('Please enter the device type.'); return; }
  if (!quantity)   { showFormError('Please select a quantity.'); return; }
  if (!location)   { showFormError('Please select a pickup location.'); return; }

  const formData = new FormData();
  formData.append('deviceType', deviceType);
  formData.append('brand',      brand || '');
  formData.append('quantity',   quantity);
  formData.append('condition',  condition || '');
  formData.append('location',   location);
  formData.append('notes',      notes);

  if (photoInput?.files.length > 0) formData.append('photo', photoInput.files[0]);

  submitBtn.disabled    = true;
  submitBtn.textContent = 'Submitting…';

  try {
    const token = getToken();
    const headers = {};
    if (token) headers['Authorization'] = 'Bearer ' + token;

    const response = await fetch('/api/submit-ewaste', {
      method: 'POST',
      headers,
      body: formData
    });

    const result = await response.json();

    if (response.ok) {
      const msg = `✅ Submitted! ID: #${result.requestId.toString().slice(-6).toUpperCase()} — Earned ${result.ecoPoints} eco points 🌿`;
      const el = document.getElementById('success-msg');
      if (el) { el.textContent = msg; el.style.display = 'block'; }
      showToast(`E-Waste submitted! +${result.ecoPoints} eco points earned 🌿`, 'success', 5000);
      resetUploadForm();

      // Refresh local user stats
      try {
        const r = await authFetch('/api/auth/me');
        if (r.ok) {
          const u = await r.json();
          setAuth(getToken(), { ...getUser(), ...u });
        }
      } catch {}

      setTimeout(() => goTo('collection'), 2500);
    } else {
      showFormError(result.error || 'Submission failed. Please try again.');
    }
  } catch (err) {
    showFormError('Cannot reach server. Make sure server.js is running on port 3000.');
    console.error(err);
  } finally {
    submitBtn.disabled    = false;
    submitBtn.textContent = 'Submit E-Waste ♻️';
  }
}

function showFormError(msg) {
  const el = document.getElementById('error-msg');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function resetUploadForm() {
  ['device-type','brand-model','notes'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  ['quantity','condition','location'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.selectedIndex = 0;
  });
  const pi = document.getElementById('photo-input');
  if (pi) pi.value = '';
  const pp = document.getElementById('photo-preview');
  if (pp) pp.style.display = 'none';
  updateEcoPreview();
}

// ══════════════════════════════════════════════════
//  RECYCLING CENTERS
// ══════════════════════════════════════════════════

let allCenters = [];

async function loadCenters() {
  const grid = document.getElementById('centers-grid');
  if (!grid) return;

  grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:60px; color:var(--gray);">Loading centers…</div>';

  try {
    const res  = await fetch('/api/centers');
    allCenters = await res.json();
    renderCenters(allCenters);
  } catch (err) {
    grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:60px; color:#e05252;">⚠️ Could not load centers. Is server.js running?</div>';
  }
}

function renderCenters(centers) {
  const grid = document.getElementById('centers-grid');
  if (!grid) return;

  if (!centers.length) {
    grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:60px; color:var(--gray);">No centers found.</div>';
    return;
  }

  grid.innerHTML = centers.map(c => `
    <div class="recycle-card" onclick="openCenterModal('${c._id}')">
      <div class="recycle-card-img" style="background:${c.gradient || 'linear-gradient(135deg,#0d3d1f,#1a6b35)'};">
        ${c.emoji || '🏭'}
      </div>
      <div class="recycle-card-body">
        <h3>${c.name}</h3>
        <div>
          <span class="recycle-tag">📍 ${c.city}</span>
          <span class="recycle-tag">✅ Certified</span>
          <span class="recycle-tag">⭐ ${c.rating}</span>
          <span class="recycle-tag">${c.capacity} Capacity</span>
        </div>
        <p>${c.description}</p>
        <div style="display:flex; gap:10px;">
          <button class="btn btn-primary" onclick="event.stopPropagation(); openCenterModal('${c._id}')">View Details →</button>
          <button class="btn btn-outline" onclick="event.stopPropagation(); window.open('https://maps.google.com?q=${encodeURIComponent(c.name + ' ' + c.city)}', '_blank')">Get Directions</button>
        </div>
      </div>
    </div>
  `).join('');
}

function filterCenters(city, btn) {
  document.querySelectorAll('#page-recycling .filter-pill').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  const filtered = city === 'all' ? allCenters : allCenters.filter(c => c.city === city);
  renderCenters(filtered);
}

function openCenterModal(id) {
  const center = allCenters.find(c => c._id === id);
  if (!center) return;

  const content = document.getElementById('center-modal-content');
  content.innerHTML = `
    <div class="center-modal-hero" style="background:${center.gradient || 'linear-gradient(135deg,#0d3d1f,#1a6b35)'}">
      ${center.emoji || '🏭'}
    </div>
    <div class="center-modal-body">
      <h2>${center.name}</h2>
      <div style="margin-bottom:12px;">
        <span class="recycle-tag">📍 ${center.city}</span>
        <span class="recycle-tag">⭐ ${center.rating} rating</span>
        <span class="recycle-tag">${center.capacity} Capacity</span>
      </div>
      <p style="color:var(--gray); font-size:14px; line-height:1.7; margin-bottom:16px;">${center.description}</p>

      <div class="center-detail-grid">
        <div class="center-detail-item">
          <label>📍 Address</label>
          <p>${center.address}</p>
        </div>
        <div class="center-detail-item">
          <label>🕐 Hours</label>
          <p>${center.operatingHours}</p>
        </div>
        <div class="center-detail-item">
          <label>📞 Phone</label>
          <p>${center.phone || 'Not available'}</p>
        </div>
        <div class="center-detail-item">
          <label>📧 Email</label>
          <p>${center.email || 'Not available'}</p>
        </div>
        <div class="center-detail-item">
          <label>♻️ Total Processed</label>
          <p>${(center.totalProcessed || 0).toLocaleString()} items</p>
        </div>
        <div class="center-detail-item">
          <label>🏆 Rating</label>
          <p>${'⭐'.repeat(Math.round(center.rating))} ${center.rating}/5</p>
        </div>
      </div>

      <div style="margin-bottom:16px;">
        <p style="font-size:13px; font-weight:600; color:var(--charcoal); margin-bottom:8px; text-transform:uppercase; letter-spacing:0.5px;">Certifications</p>
        <div>${(center.certifications || []).map(c => `<span class="cert-badge">✅ ${c}</span>`).join('') || '<span style="color:var(--gray);font-size:13px;">Not listed</span>'}</div>
      </div>

      <div>
        <p style="font-size:13px; font-weight:600; color:var(--charcoal); margin-bottom:8px; text-transform:uppercase; letter-spacing:0.5px;">Accepted Items</p>
        <div class="accepted-tags">
          ${(center.acceptedItems || []).map(item => `<span class="recycle-tag">♻️ ${item}</span>`).join('')}
        </div>
      </div>

      <div style="display:flex; gap:12px; margin-top:24px;">
        <button class="btn btn-primary" onclick="window.open('https://maps.google.com?q=${encodeURIComponent(center.name + ' ' + center.address)}', '_blank')">🗺️ Get Directions</button>
        <button class="btn btn-outline" onclick="goTo('upload'); closeCenterModal()">📦 Submit E-Waste Here</button>
      </div>
    </div>
  `;

  document.getElementById('center-modal').classList.add('open');
}

function closeCenterModal(e) {
  if (e && e.target !== document.getElementById('center-modal')) return;
  document.getElementById('center-modal').classList.remove('open');
}

// ══════════════════════════════════════════════════
//  PROFILE PAGE
// ══════════════════════════════════════════════════

async function loadProfile() {
  try {
    const res  = await authFetch('/api/auth/me');
    if (!res.ok) throw new Error('Could not load profile');
    const user = await res.json();

    // Update stored user
    setAuth(getToken(), { ...getUser(), ...user });

    setText('profile-name', user.name);
    setText('profile-email', user.email);
    setText('p-eco-pts', user.ecoPoints || 0);
    setText('p-total-items', user.totalItems || 0);
    setText('p-co2', (user.co2Saved || 0).toFixed(2) + ' kg');

    const avatarBig = document.getElementById('profile-avatar-big');
    if (avatarBig) avatarBig.textContent = user.name[0].toUpperCase();

    const roleBadge = document.getElementById('profile-role-badge');
    if (roleBadge) roleBadge.textContent = capitalize(user.role || 'user');

    const rankBadge = document.getElementById('profile-rank-badge');
    if (rankBadge) {
      const pts = user.ecoPoints || 0;
      rankBadge.textContent = pts >= 500 ? '🌲 Forest Guardian' : pts >= 200 ? '🌿 Eco Hero' : pts >= 50 ? '🌱 Seedling' : '🪴 Starter';
    }
  } catch (err) {
    showToast('Could not load profile data', 'error');
  }
}

async function changePassword() {
  const curr    = document.getElementById('curr-pw')?.value;
  const newPw   = document.getElementById('new-pw')?.value;
  const confirm = document.getElementById('confirm-pw')?.value;

  const success = document.getElementById('pw-success');
  const error   = document.getElementById('pw-error');

  if (success) success.style.display = 'none';
  if (error)   error.style.display   = 'none';

  if (!curr || !newPw || !confirm) {
    if (error) { error.textContent = 'Please fill in all fields.'; error.style.display = 'block'; }
    return;
  }
  if (newPw.length < 6) {
    if (error) { error.textContent = 'New password must be at least 6 characters.'; error.style.display = 'block'; }
    return;
  }
  if (newPw !== confirm) {
    if (error) { error.textContent = 'New passwords do not match.'; error.style.display = 'block'; }
    return;
  }

  try {
    const res  = await authFetch('/api/auth/change-password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: curr, newPassword: newPw })
    });

    const data = await res.json();

    if (res.ok) {
      if (success) { success.textContent = '✅ Password changed successfully!'; success.style.display = 'block'; }
      document.getElementById('curr-pw').value    = '';
      document.getElementById('new-pw').value     = '';
      document.getElementById('confirm-pw').value = '';
      showToast('Password updated successfully!', 'success');
    } else {
      if (error) { error.textContent = data.error || 'Failed to change password.'; error.style.display = 'block'; }
    }
  } catch (err) {
    if (error) { error.textContent = 'Server error. Please try again.'; error.style.display = 'block'; }
  }
}

// ══════════════════════════════════════════════════
//  CHARTS
// ══════════════════════════════════════════════════

let barInstance = null, lineInstance = null;

function initReportCharts() {
  setTimeout(() => {
    const bc = document.getElementById('barChart');
    if (bc) {
      if (barInstance) barInstance.destroy();
      barInstance = new Chart(bc, {
        type: 'bar',
        data: {
          labels: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug'],
          datasets: [{
            label: 'kg collected',
            data: [420,520,480,630,560,490,650,440],
            backgroundColor: (ctx) => {
              const v = ctx.parsed.y;
              return v >= 600 ? '#2ecc6a' : v >= 500 ? '#1a6b35' : '#a8f0c0';
            },
            borderRadius: 6,
          }]
        },
        options: {
          plugins: { legend: { display: false } },
          scales: {
            y: { grid: { color: '#f0f5f1' }, ticks: { font: { family: 'DM Sans' } } },
            x: { grid: { display: false },   ticks: { font: { family: 'DM Sans' } } }
          }
        }
      });
    }

    const lc = document.getElementById('lineChart');
    if (lc) {
      if (lineInstance) lineInstance.destroy();
      lineInstance = new Chart(lc, {
        type: 'line',
        data: {
          labels: ['Oct','Nov','Dec','Jan','Feb','Mar'],
          datasets: [
            {
              label: 'Items Recycled',
              data: [80,120,110,140,120,160],
              borderColor: '#1a6b35',
              backgroundColor: 'rgba(46,204,106,0.1)',
              fill: true, tension: 0.4,
              pointBackgroundColor: '#1a6b35', pointRadius: 5,
            },
            {
              label: 'Items Collected',
              data: [110,140,135,160,150,190],
              borderColor: '#2ecc6a',
              backgroundColor: 'rgba(168,240,192,0.15)',
              fill: true, tension: 0.4,
              pointBackgroundColor: '#2ecc6a', pointRadius: 5,
            }
          ]
        },
        options: {
          plugins: { legend: { position: 'top', labels: { font: { family: 'DM Sans', size: 12 } } } },
          scales: {
            y: { grid: { color: '#f0f5f1' }, ticks: { font: { family: 'DM Sans' } } },
            x: { grid: { display: false },   ticks: { font: { family: 'DM Sans' } } }
          }
        }
      });
    }
  }, 100);
}

// ══════════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════════

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);

  if (mins < 1)    return 'Just now';
  if (mins < 60)   return `${mins}m ago`;
  if (hours < 24)  return `${hours}h ago`;
  if (days < 7)    return `${days}d ago`;
  return formatDate(dateStr);
}

// ── Init on Page Load ─────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  // Pre-fill remembered email
  const remembered = localStorage.getItem('ecotrack_remember');
  if (remembered) {
    const emailInput = document.getElementById('login-email');
    if (emailInput) emailInput.value = remembered;
    const rememberCheck = document.getElementById('remember-me');
    if (rememberCheck) rememberCheck.checked = true;
  }

  // If already logged in, go to dashboard
  if (getToken()) {
    goTo('dashboard');
  } else {
    goTo('login');
  }
});
