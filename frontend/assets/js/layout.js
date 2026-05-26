/* PropRMS — Layout Injection (sidebar, topbar, tenant navbar) */

// ── Manager Sidebar ───────────────────────────────────────────────────────────

const MANAGER_NAV = [
  { href: '/manager/dashboard.html',           icon: 'bi-speedometer2',        label: 'Dashboard' },
  { href: '/manager/properties.html',          icon: 'bi-building',            label: 'Properties & Units' },
  { href: '/manager/applications.html',        icon: 'bi-file-earmark-person', label: 'Applications' },
  { href: '/manager/tenants.html',             icon: 'bi-people',              label: 'Tenants' },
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
        <button class="btn btn-sm btn-light position-relative" id="notifBtn" title="Notifications">
          <i class="bi bi-bell"></i>
          <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger d-none" id="notifBadge">0</span>
        </button>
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

function initManagerLayout(pageTitle) {
  requireRole('property_manager', 'system_admin');
  document.getElementById('wrapper').insertAdjacentHTML('afterbegin', _buildSidebar());
  document.getElementById('topbar').innerHTML = _buildTopbar(pageTitle);
  document.title = `${pageTitle} — PropRMS`;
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
    </div>`;

  document.title = `${pageTitle} — PropRMS`;
}
