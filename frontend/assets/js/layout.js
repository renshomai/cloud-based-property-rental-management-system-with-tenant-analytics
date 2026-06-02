/* PropRMS — Layout Injection (sidebar, topbar, tenant navbar) */

// ── Manager Sidebar ───────────────────────────────────────────────────────────

const MANAGER_NAV = [
  { href: '/manager/dashboard.html',           emoji: '📋', label: 'Dashboard' },
  { href: '/manager/properties.html',          emoji: '🏢', label: 'Properties' },
  { href: '/manager/tenants.html',             emoji: '👥', label: 'Tenants' },
  { href: '/manager/applications.html',        emoji: '📝', label: 'Applications' },
  { href: '/manager/leases.html',              emoji: '📄', label: 'Leases' },
  { href: '/manager/payments.html',            emoji: '💳', label: 'Payments' },
  { href: '/manager/maintenance.html',         emoji: '🔧', label: 'Maintenance' },
  { href: '/manager/analytics-dashboard.html', emoji: '📊', label: 'Analytics' },
];

const ADMIN_NAV = [
  { href: '/manager/audit-logs.html',      emoji: '📜', label: 'Audit Logs' },
  { href: '/manager/user-management.html', emoji: '👤', label: 'User Management' },
];

function _buildSidebar() {
  const cur  = window.location.pathname.split('/').pop();
  const user = getUser();

  const _navLink = ({ href, emoji, label }) =>
    `<a href="${href}" class="nav-link ${href.split('/').pop() === cur ? 'active' : ''}">
       <span class="nav-emoji">${emoji}</span> ${label}
     </a>`;

  const mainLinks = MANAGER_NAV.map(_navLink).join('');

  let adminSection = '';
  if (user && user.role === 'system_admin') {
    adminSection = `
      <div class="px-3 mt-3 mb-1"
           style="font-size:0.63rem;font-weight:700;color:#6c757d;letter-spacing:0.9px;text-transform:uppercase">
        Administration
      </div>
      ${ADMIN_NAV.map(_navLink).join('')}`;
  }

  return `
    <div id="sidebar" class="d-flex flex-column" style="min-height:100vh">
      <div class="sidebar-brand">
        <img src="/assets/img/logo.png" alt="PropRMS Logo" class="sidebar-logo">
        <span>PMS</span>
      </div>
      <div class="sidebar-section-label">MANAGER</div>
      <nav class="nav flex-column px-2 mt-1 flex-grow-1">
        ${mainLinks}
        ${adminSection}
      </nav>
      <div class="p-3">
        <button class="btn btn-sm w-100 text-start sidebar-signout"
          onclick="logout()">
          → Sign Out
        </button>
      </div>
    </div>`;
}

function _buildTopbar(pageTitle) {
  const user = getUser();
  const name = user ? user.full_name : 'Manager';
  const roleLabel = user
    ? ({ property_manager: 'Property Manager', system_admin: 'System Admin' }[user.role] || user.role)
    : '';
  return `
    <div class="topbar">
      <span class="page-title">${pageTitle}</span>
      <div class="d-flex align-items-center gap-2">
        <div class="dropdown">
          <button class="btn btn-sm btn-light position-relative" id="notifBtn"
                  data-bs-toggle="dropdown" data-bs-auto-close="outside" title="Notifications">
            <i class="bi bi-bell"></i>
            <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger d-none"
                  id="notifBadge">0</span>
          </button>
          <div class="dropdown-menu dropdown-menu-end shadow p-0" id="notifDropdown"
               style="width:360px;max-width:95vw;">
            <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
              <span class="fw-semibold small">Notifications</span>
              <button class="btn btn-link btn-sm p-0 text-muted small" id="markAllReadBtn">Mark all read</button>
            </div>
            <div id="notifList" style="max-height:320px;overflow-y:auto;">
              <div class="text-center text-muted py-3 small">Loading…</div>
            </div>
          </div>
        </div>
        <div class="dropdown">
          <button class="btn btn-sm btn-light dropdown-toggle d-flex align-items-center gap-2" data-bs-toggle="dropdown">
            ${user?.avatar_url
              ? `<img src="${user.avatar_url}" id="navAvatar" style="width:28px;height:28px;border-radius:50%;object-fit:cover">`
              : `<i class="bi bi-person-circle fs-5" id="navAvatar"></i>`}
            <span class="d-none d-md-inline">${name}</span>
          </button>
          <ul class="dropdown-menu dropdown-menu-end shadow-sm">
            <li><span class="dropdown-item-text text-muted small">${roleLabel}</span></li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item" href="#" onclick="openProfileModal();return false;">
              <i class="bi bi-person-gear me-2"></i>Edit Profile
            </a></li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item text-danger" href="#" onclick="logout();return false;">
              <i class="bi bi-box-arrow-right me-2"></i>Sign Out
            </a></li>
          </ul>
        </div>
      </div>
    </div>`;
}

function _initNotifications() {
  const user = getUser();
  if (!user) return;

  const list        = document.getElementById('notifList');
  const badge       = document.getElementById('notifBadge');
  const markAllBtn  = document.getElementById('markAllReadBtn');

  async function loadNotifs() {
    try {
      const res   = await api.get('/notifications');
      const items = res.data || [];
      if (!items.length) {
        list.innerHTML = '<div class="text-center text-muted py-3 small">No notifications yet</div>';
      } else {
        list.innerHTML = items.map(_notifItemHtml).join('');
        list.querySelectorAll('.notif-item').forEach(el => {
          el.addEventListener('click', async () => {
            const id = el.dataset.id;
            if (!el.classList.contains('bg-light')) return;
            el.classList.remove('bg-light');
            el.querySelector('.badge')?.remove();
            await api.patch(`/notifications/${id}/read`).catch(() => {});
            updateBadge();
          });
        });
      }
    } catch { list.innerHTML = '<div class="text-center text-muted py-3 small">Could not load notifications</div>'; }
  }

  async function updateBadge() {
    try {
      const res   = await api.get('/notifications/unread-count');
      const count = res.data?.count ?? 0;
      if (count > 0) {
        badge.textContent = count > 99 ? '99+' : count;
        badge.classList.remove('d-none');
      } else {
        badge.classList.add('d-none');
      }
    } catch { /* ignore */ }
  }

  if (markAllBtn) {
    markAllBtn.addEventListener('click', async () => {
      await api.patch('/notifications/read-all').catch(() => {});
      badge.classList.add('d-none');
      await loadNotifs();
    });
  }

  // Load on dropdown open
  document.getElementById('notifBtn')?.addEventListener('click', loadNotifs);

  // Initial badge count
  updateBadge();

  // Firebase real-time listener for live badge updates
  try {
    const firebaseApp = firebase.app();
    const db = firebase.database(firebaseApp);
    db.ref(`notifications/${user.user_id}`).on('child_added', () => updateBadge());
  } catch { /* Firebase not available — badge still works via REST polling */ }
}

function _injectProfileModal() {
  const html = `
    <div class="modal fade" id="profileModal" tabindex="-1" aria-labelledby="profileModalLabel">
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header">
            <h6 class="modal-title fw-bold" id="profileModalLabel">
              <i class="bi bi-person-gear me-2"></i>Edit Profile
            </h6>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="modal-body">
            <div id="profileAlert" class="alert d-none mb-3" role="alert"></div>
            <div class="text-center mb-3">
              <div id="profileAvatarPreview" style="width:80px;height:80px;border-radius:50%;margin:0 auto 10px;overflow:hidden;background:#f3f4f6;display:flex;align-items:center;justify-content:center;border:2px solid #e5e7eb;">
                <i class="bi bi-person fs-1 text-secondary"></i>
              </div>
              <label class="btn btn-sm btn-outline-secondary" style="cursor:pointer">
                <i class="bi bi-camera me-1"></i><span id="avatarBtnText">Change Photo</span>
                <input type="file" id="profileAvatarInput" accept="image/*" style="display:none" onchange="handleAvatarUpload(this)">
              </label>
              <div id="avatarUploadStatus" class="small text-muted mt-1"></div>
            </div>
            <hr class="mt-0">
            <form id="profileForm" novalidate>
              <div class="mb-3">
                <label class="form-label fw-semibold small">Email Address</label>
                <input type="email" class="form-control form-control-sm" id="profileEmail" placeholder="your@email.com">
                <div class="form-text">Leave blank to keep current email.</div>
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold small">Mobile Number</label>
                <div class="input-group input-group-sm">
                  <span class="input-group-text">+63</span>
                  <input type="text" class="form-control form-control-sm" id="profileMobile"
                         placeholder="9XXXXXXXXX" maxlength="10" inputmode="numeric">
                </div>
                <div class="form-text">Leave blank to keep current number.</div>
              </div>
              <hr>
              <p class="small text-muted mb-2 fw-semibold">Change Password</p>
              <div class="mb-3">
                <label class="form-label fw-semibold small">Current Password</label>
                <input type="password" class="form-control form-control-sm" id="profileCurrentPw"
                       placeholder="Required only if changing password">
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold small">New Password</label>
                <input type="password" class="form-control form-control-sm" id="profileNewPw"
                       placeholder="Minimum 8 characters">
              </div>
              <div class="mb-0">
                <label class="form-label fw-semibold small">Confirm New Password</label>
                <input type="password" class="form-control form-control-sm" id="profileConfirmPw"
                       placeholder="Repeat new password">
              </div>
            </form>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
            <button type="button" class="btn btn-sm btn-primary" id="profileSaveBtn" onclick="saveProfile()">
              <span class="spinner-border spinner-border-sm d-none me-1" id="profileSpinner"></span>
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.insertAdjacentHTML('beforeend', html);

  const cropHtml = `
    <style>
      .cropper-view-box, .cropper-face { border-radius: 50%; }
    </style>
    <div class="modal fade" id="cropModal" tabindex="-1" data-bs-backdrop="static">
      <div class="modal-dialog modal-lg modal-dialog-centered">
        <div class="modal-content border-0">
          <div class="modal-header" style="background:#1e293b;border-color:#334155">
            <h6 class="modal-title fw-bold text-white"><i class="bi bi-crop me-2"></i>Adjust Photo</h6>
            <button type="button" class="btn-close btn-close-white" onclick="cancelCrop()"></button>
          </div>
          <div class="modal-body p-0" style="background:#0f172a;min-height:300px;display:flex;align-items:center;justify-content:center;overflow:hidden;max-height:380px">
            <img id="cropperImg" style="display:block;max-width:100%">
          </div>
          <div class="modal-footer" style="background:#1e293b;border-color:#334155">
            <div class="d-flex gap-1 me-auto">
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.zoom(0.1)"    title="Zoom in"><i class="bi bi-zoom-in"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.zoom(-0.1)"   title="Zoom out"><i class="bi bi-zoom-out"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.rotate(-90)"  title="Rotate left"><i class="bi bi-arrow-counterclockwise"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.rotate(90)"   title="Rotate right"><i class="bi bi-arrow-clockwise"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.reset()"      title="Reset"><i class="bi bi-arrow-repeat"></i></button>
            </div>
            <button class="btn btn-sm btn-outline-secondary" onclick="cancelCrop()">Cancel</button>
            <button class="btn btn-sm btn-primary" onclick="applyCrop()">
              <i class="bi bi-check2 me-1"></i>Apply
            </button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.insertAdjacentHTML('beforeend', cropHtml);
}

let _profileModal      = null;
let _cropModal         = null;
let _ci                = null;   // Cropper.js instance
let _pendingAvatarBlob = null;

function _loadCropper() {
  return new Promise(resolve => {
    if (window.Cropper) { resolve(); return; }
    const link = document.createElement('link');
    link.rel  = 'stylesheet';
    link.href = 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.2/cropper.min.css';
    document.head.appendChild(link);
    const script = document.createElement('script');
    script.src    = 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.2/cropper.min.js';
    script.onload = resolve;
    document.head.appendChild(script);
  });
}

function openProfileModal() {
  if (!_profileModal) {
    _injectProfileModal();
    _profileModal = new bootstrap.Modal(document.getElementById('profileModal'));
  }
  const user = getUser();
  if (user) {
    document.getElementById('profileEmail').value  = '';
    document.getElementById('profileEmail').placeholder = user.email || 'your@email.com';
    const mobile = (user.mobile_number || '').replace(/^\+63/, '');
    document.getElementById('profileMobile').value = '';
    document.getElementById('profileMobile').placeholder = mobile || '9XXXXXXXXX';
    // Show current avatar in preview
    const preview = document.getElementById('profileAvatarPreview');
    preview.innerHTML = user.avatar_url
      ? `<img src="${user.avatar_url}" style="width:100%;height:100%;object-fit:cover">`
      : `<i class="bi bi-person fs-1 text-secondary"></i>`;
  }
  ['profileCurrentPw','profileNewPw','profileConfirmPw'].forEach(id => {
    document.getElementById(id).value = '';
  });
  _pendingAvatarBlob = null;
  document.getElementById('profileAvatarInput').value = '';
  document.getElementById('avatarUploadStatus').textContent = '';
  document.getElementById('avatarUploadStatus').className = 'small text-muted mt-1';
  const alertEl = document.getElementById('profileAlert');
  alertEl.className = 'alert d-none mb-3';
  alertEl.textContent = '';
  _profileModal.show();
}

async function saveProfile() {
  const alertEl = document.getElementById('profileAlert');
  const saveBtn = document.getElementById('profileSaveBtn');
  const spinner = document.getElementById('profileSpinner');

  const email      = document.getElementById('profileEmail').value.trim();
  const mobile     = document.getElementById('profileMobile').value.trim();
  const currentPw  = document.getElementById('profileCurrentPw').value;
  const newPw      = document.getElementById('profileNewPw').value;
  const confirmPw  = document.getElementById('profileConfirmPw').value;

  // Client-side validation
  if (newPw && newPw !== confirmPw) {
    alertEl.textContent = 'New passwords do not match.';
    alertEl.className   = 'alert alert-danger mb-3';
    return;
  }
  if (newPw && newPw.length < 8) {
    alertEl.textContent = 'New password must be at least 8 characters.';
    alertEl.className   = 'alert alert-danger mb-3';
    return;
  }
  if (!email && !mobile && !newPw && !_pendingAvatarBlob) {
    alertEl.textContent = 'No changes entered.';
    alertEl.className   = 'alert alert-warning mb-3';
    return;
  }

  saveBtn.disabled = true;
  spinner.classList.remove('d-none');
  alertEl.className = 'alert d-none mb-3';

  try {
    // 1. Upload avatar if the user cropped one
    if (_pendingAvatarBlob) {
      const formData = new FormData();
      formData.append('avatar', _pendingAvatarBlob, 'avatar.jpg');
      const resp = await fetch('/api/v1/auth/avatar', {
        method:  'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body:    formData,
      });
      const avatarData = await resp.json();
      if (!avatarData.success) throw new Error(avatarData.message || 'Avatar upload failed.');

      const stored = getUser();
      saveSession(getToken(), stored.role, { ...stored, avatar_url: avatarData.data.avatar_url });

      const navEl = document.getElementById('navAvatar');
      if (navEl) {
        const img = document.createElement('img');
        img.id    = 'navAvatar';
        img.src   = avatarData.data.avatar_url;
        img.style.cssText = 'width:28px;height:28px;border-radius:50%;object-fit:cover';
        navEl.replaceWith(img);
      }
      _pendingAvatarBlob = null;
    }

    // 2. Save profile field changes if any
    if (email || mobile || newPw) {
      const payload = {};
      if (email)   payload.email            = email;
      if (mobile)  payload.mobile_number    = mobile;
      if (newPw) { payload.new_password     = newPw;
                   payload.current_password = currentPw; }

      const res = await api.patch('/auth/profile', payload);
      const updated = res.data?.user;
      if (updated) {
        const stored = getUser();
        saveSession(getToken(), updated.role, { ...stored, ...updated });
      }
    }

    alertEl.textContent = 'Profile updated successfully.';
    alertEl.className   = 'alert alert-success mb-3';
    setTimeout(() => { _profileModal.hide(); }, 1200);
  } catch (err) {
    alertEl.textContent = err.message || 'Failed to save changes.';
    alertEl.className   = 'alert alert-danger mb-3';
  } finally {
    saveBtn.disabled = false;
    spinner.classList.add('d-none');
  }
}

async function handleAvatarUpload(input) {
  if (!input.files[0]) return;
  const objectUrl = URL.createObjectURL(input.files[0]);
  input.value = '';

  await _loadCropper();

  if (!_cropModal) {
    _cropModal = new bootstrap.Modal(document.getElementById('cropModal'));
  }

  // Re-init cropper each time the modal opens
  document.getElementById('cropModal').addEventListener('shown.bs.modal', () => {
    if (_ci) { _ci.destroy(); _ci = null; }
    const img = document.getElementById('cropperImg');
    img.src = objectUrl;
    _ci = new Cropper(img, {
      aspectRatio:       1,
      viewMode:          1,
      dragMode:          'move',
      cropBoxResizable:  false,
      background:        false,
      autoCropArea:      0.85,
    });
  }, { once: true });

  // Hide profile modal first, then open crop modal
  _profileModal.hide();
  document.getElementById('profileModal').addEventListener('hidden.bs.modal', () => {
    _cropModal.show();
  }, { once: true });
}

function applyCrop() {
  if (!_ci) return;
  _ci.getCroppedCanvas({ width: 400, height: 400, imageSmoothingQuality: 'high' })
    .toBlob(blob => {
      _pendingAvatarBlob = blob;

      const preview = document.getElementById('profileAvatarPreview');
      preview.innerHTML = `<img src="${URL.createObjectURL(blob)}" style="width:100%;height:100%;object-fit:cover">`;

      const statusEl = document.getElementById('avatarUploadStatus');
      statusEl.textContent = 'Photo ready — click Save Changes to apply.';
      statusEl.className   = 'small text-primary mt-1';

      _ci.destroy(); _ci = null;
      _cropModal.hide();
      document.getElementById('cropModal').addEventListener('hidden.bs.modal', () => {
        _profileModal.show();
      }, { once: true });
    }, 'image/jpeg', 0.9);
}

function cancelCrop() {
  if (_ci) { _ci.destroy(); _ci = null; }
  _cropModal.hide();
  document.getElementById('cropModal').addEventListener('hidden.bs.modal', () => {
    _profileModal.show();
  }, { once: true });
}

function initManagerLayout(pageTitle) {
  requireRole('property_manager', 'system_admin');
  document.getElementById('wrapper').insertAdjacentHTML('afterbegin', _buildSidebar());
  document.getElementById('topbar').innerHTML = _buildTopbar(pageTitle);
  document.title = `${pageTitle} — PropRMS`;
  _initNotifications();
}

// ── Tenant Navbar ─────────────────────────────────────────────────────────────

const TENANT_NAV = [
  { href: '/tenant/dashboard.html',   icon: 'bi-house',       label: 'Dashboard' },
  { href: '/tenant/browse.html',      icon: 'bi-search',      label: 'Browse Units' },
  { href: '/tenant/lease.html',       icon: 'bi-file-text',   label: 'My Lease' },
  { href: '/tenant/payments.html',    icon: 'bi-cash-stack',  label: 'Payments' },
  { href: '/tenant/maintenance.html', icon: 'bi-tools',       label: 'Maintenance' },
];

function initTenantLayout(pageTitle) {
  requireRole('tenant');
  const cur   = window.location.pathname.split('/').pop();
  const user  = getUser();
  const links = TENANT_NAV.map(({ href, icon, label }) =>
    `<li class="nav-item">
       <a class="nav-link ${href.endsWith(cur) ? 'active fw-semibold' : ''}" href="${href}">
         <i class="bi ${icon} me-1"></i>${label}
       </a>
     </li>`
  ).join('');

  document.getElementById('tenantNav').innerHTML = `
    <div class="container-fluid">
      <a class="navbar-brand fw-bold" href="/tenant/dashboard.html">
        <i class="bi bi-building-fill me-1"></i>PropRMS
      </a>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#tenantNavMenu">
        <span class="navbar-toggler-icon"></span>
      </button>
      <div class="collapse navbar-collapse" id="tenantNavMenu">
        <ul class="navbar-nav me-auto">${links}</ul>
        <div class="d-flex align-items-center gap-2">
          <div class="dropdown">
            <button class="btn btn-sm btn-outline-light position-relative" id="notifBtn"
                    data-bs-toggle="dropdown" data-bs-auto-close="outside" title="Notifications">
              <i class="bi bi-bell"></i>
              <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger d-none"
                    id="notifBadge">0</span>
            </button>
            <div class="dropdown-menu dropdown-menu-end shadow p-0" id="notifDropdown"
                 style="width:340px;max-width:95vw;">
              <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
                <span class="fw-semibold small">Notifications</span>
                <button class="btn btn-link btn-sm p-0 text-muted small" id="markAllReadBtn">Mark all read</button>
              </div>
              <div id="notifList" style="max-height:300px;overflow-y:auto;">
                <div class="text-center text-muted py-3 small">Loading…</div>
              </div>
            </div>
          </div>
          <div class="dropdown">
            <button class="btn btn-sm btn-outline-light dropdown-toggle d-flex align-items-center gap-2" data-bs-toggle="dropdown">
              ${user?.avatar_url
                ? `<img src="${user.avatar_url}" id="navAvatar" style="width:26px;height:26px;border-radius:50%;object-fit:cover">`
                : `<i class="bi bi-person-circle" id="navAvatar"></i>`}
              ${user ? user.full_name : 'Tenant'}
            </button>
            <ul class="dropdown-menu dropdown-menu-end shadow-sm">
              <li><a class="dropdown-item" href="#" onclick="openProfileModal();return false;">
                <i class="bi bi-person-gear me-2"></i>Edit Profile
              </a></li>
              <li><hr class="dropdown-divider"></li>
              <li><a class="dropdown-item text-danger" href="#" onclick="logout();return false;">
                <i class="bi bi-box-arrow-right me-2"></i>Sign Out
              </a></li>
            </ul>
          </div>
        </div>
      </div>
    </div>`;
}

function _notifItemHtml(n) {
  const icons = {
    payment_reminder:   'bi-cash-stack text-success',
    lease_activation:   'bi-file-text text-primary',
    maintenance_update: 'bi-tools text-warning',
    application_status: 'bi-file-earmark-person text-info',
    system_alert:       'bi-exclamation-triangle text-danger',
  };
  const icon = icons[n.type] || 'bi-bell text-muted';
  const time = new Date(n.created_at).toLocaleString('en-PH', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });
  return `
    <div class="notif-item px-3 py-2 border-bottom d-flex gap-2 align-items-start
                ${n.is_read ? '' : 'bg-light'}"
         style="cursor:pointer" data-id="${n.notification_id}" data-type="${n.type || ''}">
      <i class="bi ${icon} mt-1 flex-shrink-0"></i>
      <div class="flex-grow-1 overflow-hidden">
        <div class="small lh-sm">${n.message}</div>
        <div class="text-muted" style="font-size:0.72rem">${time}</div>
      </div>
      ${n.is_read ? '' : '<span class="badge rounded-pill bg-primary align-self-center" style="font-size:0.5rem">&nbsp;</span>'}
    </div>`;
}

function _initNotifications() {
  const user = getUser();
  if (!user) return;

  const list        = document.getElementById('notifList');
  const badge       = document.getElementById('notifBadge');
  const markAllBtn  = document.getElementById('markAllReadBtn');

  async function loadNotifs() {
    try {
      const res   = await api.get('/notifications');
      const items = res.data || [];
      if (!items.length) {
        list.innerHTML = '<div class="text-center text-muted py-3 small">No notifications yet</div>';
      } else {
        list.innerHTML = items.map(_notifItemHtml).join('');
        list.querySelectorAll('.notif-item').forEach(el => {
          el.addEventListener('click', async () => {
            const id = el.dataset.id;
            const type = el.dataset.type;
            if (el.classList.contains('bg-light')) {
              el.classList.remove('bg-light');
              el.querySelector('.badge')?.remove();
              await api.patch(`/notifications/${id}/read`).catch(() => {});
              updateBadge();
            }
            // Navigate to relevant page based on notification type
            const routes = {
              system_alert:       '/manager/tenants.html',
              payment_reminder:   '/manager/payments.html',
              lease_activation:   '/manager/leases.html',
              maintenance_update: '/manager/maintenance.html',
              application_status: '/manager/applications.html',
            };
            if (routes[type]) window.location.href = routes[type];
          });
        });
      }
    } catch { list.innerHTML = '<div class="text-center text-muted py-3 small">Could not load notifications</div>'; }
  }

  async function updateBadge() {
    try {
      const res   = await api.get('/notifications/unread-count');
      const count = res.data?.count ?? 0;
      if (count > 0) {
        badge.textContent = count > 99 ? '99+' : count;
        badge.classList.remove('d-none');
      } else {
        badge.classList.add('d-none');
      }
    } catch { /* ignore */ }
  }

  if (markAllBtn) {
    markAllBtn.addEventListener('click', async () => {
      await api.patch('/notifications/read-all').catch(() => {});
      badge.classList.add('d-none');
      await loadNotifs();
    });
  }

  // Load on dropdown open
  document.getElementById('notifBtn')?.addEventListener('click', loadNotifs);

  // Initial badge count
  updateBadge();

  // Firebase real-time listener for live badge updates
  try {
    const firebaseApp = firebase.app();
    const db = firebase.database(firebaseApp);
    db.ref(`notifications/${user.user_id}`).on('child_added', () => updateBadge());
  } catch { /* Firebase not available — badge still works via REST polling */ }
}

function _injectProfileModal() {
  const html = `
    <div class="modal fade" id="profileModal" tabindex="-1" aria-labelledby="profileModalLabel">
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header">
            <h6 class="modal-title fw-bold" id="profileModalLabel">
              <i class="bi bi-person-gear me-2"></i>Edit Profile
            </h6>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="modal-body">
            <div id="profileAlert" class="alert d-none mb-3" role="alert"></div>
            <div class="text-center mb-3">
              <div id="profileAvatarPreview" style="width:80px;height:80px;border-radius:50%;margin:0 auto 10px;overflow:hidden;background:#f3f4f6;display:flex;align-items:center;justify-content:center;border:2px solid #e5e7eb;">
                <i class="bi bi-person fs-1 text-secondary"></i>
              </div>
              <label class="btn btn-sm btn-outline-secondary" style="cursor:pointer">
                <i class="bi bi-camera me-1"></i><span id="avatarBtnText">Change Photo</span>
                <input type="file" id="profileAvatarInput" accept="image/*" style="display:none" onchange="handleAvatarUpload(this)">
              </label>
              <div id="avatarUploadStatus" class="small text-muted mt-1"></div>
            </div>
            <hr class="mt-0">
            <form id="profileForm" novalidate>
              <div class="mb-3">
                <label class="form-label fw-semibold small">Email Address</label>
                <input type="email" class="form-control form-control-sm" id="profileEmail" placeholder="your@email.com">
                <div class="form-text">Leave blank to keep current email.</div>
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold small">Mobile Number</label>
                <div class="input-group input-group-sm">
                  <span class="input-group-text">+63</span>
                  <input type="text" class="form-control form-control-sm" id="profileMobile"
                         placeholder="9XXXXXXXXX" maxlength="10" inputmode="numeric">
                </div>
                <div class="form-text">Leave blank to keep current number.</div>
              </div>
              <hr>
              <p class="small text-muted mb-2 fw-semibold">Change Password</p>
              <div class="mb-3">
                <label class="form-label fw-semibold small">Current Password</label>
                <input type="password" class="form-control form-control-sm" id="profileCurrentPw"
                       placeholder="Required only if changing password">
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold small">New Password</label>
                <input type="password" class="form-control form-control-sm" id="profileNewPw"
                       placeholder="Minimum 8 characters">
              </div>
              <div class="mb-0">
                <label class="form-label fw-semibold small">Confirm New Password</label>
                <input type="password" class="form-control form-control-sm" id="profileConfirmPw"
                       placeholder="Repeat new password">
              </div>
            </form>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
            <button type="button" class="btn btn-sm btn-primary" id="profileSaveBtn" onclick="saveProfile()">
              <span class="spinner-border spinner-border-sm d-none me-1" id="profileSpinner"></span>
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.insertAdjacentHTML('beforeend', html);

  const cropHtml = `
    <style>
      .cropper-view-box, .cropper-face { border-radius: 50%; }
    </style>
    <div class="modal fade" id="cropModal" tabindex="-1" data-bs-backdrop="static">
      <div class="modal-dialog modal-lg modal-dialog-centered">
        <div class="modal-content border-0">
          <div class="modal-header" style="background:#1e293b;border-color:#334155">
            <h6 class="modal-title fw-bold text-white"><i class="bi bi-crop me-2"></i>Adjust Photo</h6>
            <button type="button" class="btn-close btn-close-white" onclick="cancelCrop()"></button>
          </div>
          <div class="modal-body p-0" style="background:#0f172a;min-height:300px;display:flex;align-items:center;justify-content:center;overflow:hidden;max-height:380px">
            <img id="cropperImg" style="display:block;max-width:100%">
          </div>
          <div class="modal-footer" style="background:#1e293b;border-color:#334155">
            <div class="d-flex gap-1 me-auto">
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.zoom(0.1)"    title="Zoom in"><i class="bi bi-zoom-in"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.zoom(-0.1)"   title="Zoom out"><i class="bi bi-zoom-out"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.rotate(-90)"  title="Rotate left"><i class="bi bi-arrow-counterclockwise"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.rotate(90)"   title="Rotate right"><i class="bi bi-arrow-clockwise"></i></button>
              <button class="btn btn-sm btn-outline-light" onclick="_ci&&_ci.reset()"      title="Reset"><i class="bi bi-arrow-repeat"></i></button>
            </div>
            <button class="btn btn-sm btn-outline-secondary" onclick="cancelCrop()">Cancel</button>
            <button class="btn btn-sm btn-primary" onclick="applyCrop()">
              <i class="bi bi-check2 me-1"></i>Apply
            </button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.insertAdjacentHTML('beforeend', cropHtml);
}

let _profileModal      = null;
let _cropModal         = null;
let _ci                = null;   // Cropper.js instance
let _pendingAvatarBlob = null;

function _loadCropper() {
  return new Promise(resolve => {
    if (window.Cropper) { resolve(); return; }
    const link = document.createElement('link');
    link.rel  = 'stylesheet';
    link.href = 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.2/cropper.min.css';
    document.head.appendChild(link);
    const script = document.createElement('script');
    script.src    = 'https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.6.2/cropper.min.js';
    script.onload = resolve;
    document.head.appendChild(script);
  });
}

function openProfileModal() {
  if (!_profileModal) {
    _injectProfileModal();
    _profileModal = new bootstrap.Modal(document.getElementById('profileModal'));
  }
  const user = getUser();
  if (user) {
    document.getElementById('profileEmail').value  = '';
    document.getElementById('profileEmail').placeholder = user.email || 'your@email.com';
    const mobile = (user.mobile_number || '').replace(/^\+63/, '');
    document.getElementById('profileMobile').value = '';
    document.getElementById('profileMobile').placeholder = mobile || '9XXXXXXXXX';
    // Show current avatar in preview
    const preview = document.getElementById('profileAvatarPreview');
    preview.innerHTML = user.avatar_url
      ? `<img src="${user.avatar_url}" style="width:100%;height:100%;object-fit:cover">`
      : `<i class="bi bi-person fs-1 text-secondary"></i>`;
  }
  ['profileCurrentPw','profileNewPw','profileConfirmPw'].forEach(id => {
    document.getElementById(id).value = '';
  });
  _pendingAvatarBlob = null;
  document.getElementById('profileAvatarInput').value = '';
  document.getElementById('avatarUploadStatus').textContent = '';
  document.getElementById('avatarUploadStatus').className = 'small text-muted mt-1';
  const alertEl = document.getElementById('profileAlert');
  alertEl.className = 'alert d-none mb-3';
  alertEl.textContent = '';
  _profileModal.show();
}

async function saveProfile() {
  const alertEl = document.getElementById('profileAlert');
  const saveBtn = document.getElementById('profileSaveBtn');
  const spinner = document.getElementById('profileSpinner');

  const email      = document.getElementById('profileEmail').value.trim();
  const mobile     = document.getElementById('profileMobile').value.trim();
  const currentPw  = document.getElementById('profileCurrentPw').value;
  const newPw      = document.getElementById('profileNewPw').value;
  const confirmPw  = document.getElementById('profileConfirmPw').value;

  // Client-side validation
  if (newPw && newPw !== confirmPw) {
    alertEl.textContent = 'New passwords do not match.';
    alertEl.className   = 'alert alert-danger mb-3';
    return;
  }
  if (newPw && newPw.length < 8) {
    alertEl.textContent = 'New password must be at least 8 characters.';
    alertEl.className   = 'alert alert-danger mb-3';
    return;
  }
  if (!email && !mobile && !newPw && !_pendingAvatarBlob) {
    alertEl.textContent = 'No changes entered.';
    alertEl.className   = 'alert alert-warning mb-3';
    return;
  }

  saveBtn.disabled = true;
  spinner.classList.remove('d-none');
  alertEl.className = 'alert d-none mb-3';

  try {
    // 1. Upload avatar if the user cropped one
    if (_pendingAvatarBlob) {
      const formData = new FormData();
      formData.append('avatar', _pendingAvatarBlob, 'avatar.jpg');
      const resp = await fetch('/api/v1/auth/avatar', {
        method:  'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body:    formData,
      });
      const avatarData = await resp.json();
      if (!avatarData.success) throw new Error(avatarData.message || 'Avatar upload failed.');

      const stored = getUser();
      saveSession(getToken(), stored.role, { ...stored, avatar_url: avatarData.data.avatar_url });

      const navEl = document.getElementById('navAvatar');
      if (navEl) {
        const img = document.createElement('img');
        img.id    = 'navAvatar';
        img.src   = avatarData.data.avatar_url;
        img.style.cssText = 'width:28px;height:28px;border-radius:50%;object-fit:cover';
        navEl.replaceWith(img);
      }
      _pendingAvatarBlob = null;
    }

    // 2. Save profile field changes if any
    if (email || mobile || newPw) {
      const payload = {};
      if (email)   payload.email            = email;
      if (mobile)  payload.mobile_number    = mobile;
      if (newPw) { payload.new_password     = newPw;
                   payload.current_password = currentPw; }

      const res = await api.patch('/auth/profile', payload);
      const updated = res.data?.user;
      if (updated) {
        const stored = getUser();
        saveSession(getToken(), updated.role, { ...stored, ...updated });
      }
    }

    alertEl.textContent = 'Profile updated successfully.';
    alertEl.className   = 'alert alert-success mb-3';
    setTimeout(() => { _profileModal.hide(); }, 1200);
  } catch (err) {
    alertEl.textContent = err.message || 'Failed to save changes.';
    alertEl.className   = 'alert alert-danger mb-3';
  } finally {
    saveBtn.disabled = false;
    spinner.classList.add('d-none');
  }
}

async function handleAvatarUpload(input) {
  if (!input.files[0]) return;
  const objectUrl = URL.createObjectURL(input.files[0]);
  input.value = '';

  await _loadCropper();

  if (!_cropModal) {
    _cropModal = new bootstrap.Modal(document.getElementById('cropModal'));
  }

  // Re-init cropper each time the modal opens
  document.getElementById('cropModal').addEventListener('shown.bs.modal', () => {
    if (_ci) { _ci.destroy(); _ci = null; }
    const img = document.getElementById('cropperImg');
    img.src = objectUrl;
    _ci = new Cropper(img, {
      aspectRatio:       1,
      viewMode:          1,
      dragMode:          'move',
      cropBoxResizable:  false,
      background:        false,
      autoCropArea:      0.85,
    });
  }, { once: true });

  // Hide profile modal first, then open crop modal
  _profileModal.hide();
  document.getElementById('profileModal').addEventListener('hidden.bs.modal', () => {
    _cropModal.show();
  }, { once: true });
}

function applyCrop() {
  if (!_ci) return;
  _ci.getCroppedCanvas({ width: 400, height: 400, imageSmoothingQuality: 'high' })
    .toBlob(blob => {
      _pendingAvatarBlob = blob;

      const preview = document.getElementById('profileAvatarPreview');
      preview.innerHTML = `<img src="${URL.createObjectURL(blob)}" style="width:100%;height:100%;object-fit:cover">`;

      const statusEl = document.getElementById('avatarUploadStatus');
      statusEl.textContent = 'Photo ready — click Save Changes to apply.';
      statusEl.className   = 'small text-primary mt-1';

      _ci.destroy(); _ci = null;
      _cropModal.hide();
      document.getElementById('cropModal').addEventListener('hidden.bs.modal', () => {
        _profileModal.show();
      }, { once: true });
    }, 'image/jpeg', 0.9);
}

function cancelCrop() {
  if (_ci) { _ci.destroy(); _ci = null; }
  _cropModal.hide();
  document.getElementById('cropModal').addEventListener('hidden.bs.modal', () => {
    _profileModal.show();
  }, { once: true });
}

function initManagerLayout(pageTitle) {
  requireRole('property_manager', 'system_admin');
  document.getElementById('wrapper').insertAdjacentHTML('afterbegin', _buildSidebar());
  document.getElementById('topbar').innerHTML = _buildTopbar(pageTitle);
  document.title = `${pageTitle} — PropRMS`;
  _initNotifications();
}

// ── Tenant Navbar ─────────────────────────────────────────────────────────────

const TENANT_NAV = [
  { href: '/tenant/dashboard.html',   emoji: '🏠', label: 'Dashboard' },
  { href: '/tenant/browse.html',      emoji: '🔍', label: 'Browse Units' },
  { href: '/tenant/lease.html',       emoji: '📄', label: 'My Lease' },
  { href: '/tenant/payments.html',    emoji: '💳', label: 'Payments' },
  { href: '/tenant/maintenance.html', emoji: '🔧', label: 'Maintenance' },
];

function initTenantLayout(pageTitle) {
  requireRole('tenant');
  const cur   = window.location.pathname.split('/').pop();
  const user  = getUser();
  const links = TENANT_NAV.map(({ href, emoji, label }) =>
    `<a href="${href}" class="nav-link ${href.split('/').pop() === cur ? 'active' : ''}">
       <span class="nav-emoji">${emoji}</span> ${label}
     </a>`
  ).join('');

  document.getElementById('wrapper').insertAdjacentHTML('afterbegin', `
    <div id="sidebar" class="d-flex flex-column" style="min-height:100vh">
      <div class="sidebar-brand">
        <img src="/assets/img/logo.png" alt="PropRMS Logo" class="sidebar-logo">
        <span>PMS</span>
      </div>
      <div class="sidebar-section-label">TENANT</div>
      <nav class="nav flex-column px-2 mt-1 flex-grow-1">
        ${links}
      </nav>
      <div class="p-3">
        <button class="btn btn-sm w-100 text-start sidebar-signout"
          onclick="logout()">
          → Sign Out
        </button>
      </div>
    </div>`);

  const topbar = document.getElementById('topbar');
  if (topbar) {
    const name = user ? user.full_name : 'Tenant';
    topbar.innerHTML = `
      <div class="topbar">
        <span class="page-title">${pageTitle}</span>
        <div class="d-flex align-items-center gap-2">
          <div class="dropdown">
            <button class="btn btn-sm btn-light position-relative" id="notifBtn"
                    data-bs-toggle="dropdown" data-bs-auto-close="outside" title="Notifications">
              <i class="bi bi-bell"></i>
              <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger d-none"
                    id="notifBadge">0</span>
            </button>
            <div class="dropdown-menu dropdown-menu-end shadow p-0" id="notifDropdown"
                 style="width:340px;max-width:95vw;">
              <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
                <span class="fw-semibold small">Notifications</span>
                <button class="btn btn-link btn-sm p-0 text-muted small" id="markAllReadBtn">Mark all read</button>
              </div>
              <div id="notifList" style="max-height:300px;overflow-y:auto;">
                <div class="text-center text-muted py-3 small">Loading…</div>
              </div>
            </div>
          </div>
          <div class="dropdown">
            <button class="btn btn-sm btn-light dropdown-toggle d-flex align-items-center gap-2" data-bs-toggle="dropdown">
              ${user?.avatar_url
                ? `<img src="${user.avatar_url}" id="navAvatar" style="width:28px;height:28px;border-radius:50%;object-fit:cover">`
                : `<i class="bi bi-person-circle fs-5" id="navAvatar"></i>`}
              <span class="d-none d-md-inline">${name}</span>
            </button>
            <ul class="dropdown-menu dropdown-menu-end shadow-sm">
              <li><a class="dropdown-item" href="#" onclick="openProfileModal();return false;">
                <i class="bi bi-person-gear me-2"></i>Edit Profile
              </a></li>
              <li><hr class="dropdown-divider"></li>
              <li><a class="dropdown-item text-danger" href="#" onclick="logout();return false;">
                <i class="bi bi-box-arrow-right me-2"></i>Sign Out
              </a></li>
            </ul>
          </div>
        </div>
      </div>`;
  }

  document.title = `${pageTitle} — PropRMS`;
  _initNotifications();
}
