/* PropRMS — Layout Injection (sidebar, topbar, tenant navbar) */

// ── Manager Sidebar ───────────────────────────────────────────────────────────

const MANAGER_NAV = [
  { href: '/manager/dashboard.html',           icon: 'bi-speedometer2',        label: 'Dashboard' },
  { href: '/manager/properties.html',          icon: 'bi-building',            label: 'Properties & Units' },
  { href: '/manager/tenants.html',             icon: 'bi-people',              label: 'Tenants' },
  { href: '/manager/applications.html',        icon: 'bi-file-earmark-person', label: 'Applications' },
  { href: '/manager/leases.html',              icon: 'bi-file-text',           label: 'Leases' },
  { href: '/manager/payments.html',            icon: 'bi-cash-stack',          label: 'Payments' },
  { href: '/manager/maintenance.html',         icon: 'bi-tools',               label: 'Maintenance' },
  { href: '/manager/analytics-dashboard.html', icon: 'bi-bar-chart-line',      label: 'Analytics' },
];

function _buildSidebar() {
  const cur = window.location.pathname.split('/').pop();
  const links = MANAGER_NAV.map(({ href, icon, label }) =>
    `<a href="${href}" class="nav-link ${href.split('/').pop() === cur ? 'active' : ''}">
       <i class="bi ${icon}"></i> ${label}
     </a>`
  ).join('');

  return `
    <div id="sidebar" class="d-flex flex-column" style="min-height:100vh">
      <div class="sidebar-brand">
        <span><i class="bi bi-building-fill me-2"></i>PropRMS</span>
        <small>Property Rental Management</small>
      </div>
      <nav class="nav flex-column px-2 mt-1 flex-grow-1">${links}</nav>
      <div class="p-3">
        <button class="btn btn-sm w-100 text-white"
          style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15)"
          onclick="logout()">
          <i class="bi bi-box-arrow-right me-1"></i> Sign Out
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
            <i class="bi bi-person-circle fs-5"></i>
            <span class="d-none d-md-inline">${name}</span>
          </button>
          <ul class="dropdown-menu dropdown-menu-end shadow-sm">
            <li><span class="dropdown-item-text text-muted small">${roleLabel}</span></li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item text-danger" href="#" onclick="logout();return false;">
              <i class="bi bi-box-arrow-right me-2"></i>Sign Out
            </a></li>
          </ul>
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
         style="cursor:pointer" data-id="${n.notification_id}">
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
            <button class="btn btn-sm btn-outline-light dropdown-toggle" data-bs-toggle="dropdown">
              <i class="bi bi-person-circle me-1"></i>${user ? user.full_name : 'Tenant'}
            </button>
            <ul class="dropdown-menu dropdown-menu-end shadow-sm">
              <li><a class="dropdown-item text-danger" href="#" onclick="logout();return false;">
                <i class="bi bi-box-arrow-right me-2"></i>Sign Out
              </a></li>
            </ul>
          </div>
        </div>
      </div>
    </div>`;

  document.title = `${pageTitle} — PropRMS`;
  _initNotifications();
}
