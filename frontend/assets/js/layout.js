/* PropRMS — Layout Injection (sidebar, topbar, tenant navbar) */

// ── Manager Sidebar ───────────────────────────────────────────────────────────

const MANAGER_NAV = [
  { href: 'file:///C:/Users/prave/OneDrive/Documents/ViberDownloads/cloud-based-property-rental-management-system-with-tenant-analytics/frontend/manager/analytics-dashboard.html', emoji: '📋', label: 'Dashboard' },
  { href: 'file:///C:/Users/prave/OneDrive/Documents/ViberDownloads/cloud-based-property-rental-management-system-with-tenant-analytics/frontend/manager/properties.html',          emoji: '🏢', label: 'Properties' },
  { href: 'file:///C:/Users/prave/OneDrive/Documents/ViberDownloads/cloud-based-property-rental-management-system-with-tenant-analytics/frontend/manager/tenants.html',             emoji: '👥', label: 'Tenants' },
  { href: 'file:///C:/Users/prave/OneDrive/Documents/ViberDownloads/cloud-based-property-rental-management-system-with-tenant-analytics/frontend/manager/leases.html',              emoji: '📄', label: 'Leases' },
  { href: 'file:///C:/Users/prave/OneDrive/Documents/ViberDownloads/cloud-based-property-rental-management-system-with-tenant-analytics/frontend/manager/payments.html',            emoji: '💳', label: 'Payments' },
  { href: 'file:///C:/Users/prave/OneDrive/Documents/ViberDownloads/cloud-based-property-rental-management-system-with-tenant-analytics/frontend/manager/maintenance.html',         emoji: '🔧', label: 'Maintenance' },
  { href: 'file:///C:/Users/prave/OneDrive/Documents/ViberDownloads/cloud-based-property-rental-management-system-with-tenant-analytics/frontend/manager/tenant-analytics.html',    emoji: '📊', label: 'Analytics' },
];

function _buildSidebar() {
  const cur = window.location.pathname.split('/').pop();
  const links = MANAGER_NAV.map(({ href, emoji, label }) =>
    `<a href="${href}" class="nav-link ${href.endsWith(cur) ? 'active' : ''}">
       <span class="nav-emoji">${emoji}</span> ${label}
     </a>`
  ).join('');

  return `
    <div id="sidebar" class="d-flex flex-column" style="min-height:100vh">
      <div class="sidebar-brand">
        <div class="brand-icon">P</div>
        <span>PMS</span>
      </div>
      <div class="sidebar-section-label">Manager</div>
      <nav class="nav flex-column px-1 flex-grow-1">${links}</nav>
      <div class="p-3">
        <button class="btn btn-sm w-100 text-start"
          style="color:#6c757d;font-size:0.85rem;"
          onclick="logout()">
          <span style="margin-right:4px;">➜]</span> Sign Out
        </button>
      </div>
    </div>`;
}

function _buildTopbar(pageTitle) {
  const user = getUser();
  const name = user ? user.full_name : 'Admin';
  const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  return `
    <div class="topbar">
      <span class="page-title">Property Manager · <strong>${name}</strong></span>
      <div class="d-flex align-items-center gap-2">
        <button class="btn btn-sm btn-light position-relative" id="notifBtn" title="Notifications">
          <i class="bi bi-bell"></i>
          <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" id="notifBadge" style="font-size:0.6rem;">3</span>
        </button>
        <div class="d-flex align-items-center gap-1">
          <div style="width:32px;height:32px;border-radius:50%;background:var(--prms-primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:600;">${initials}</div>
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
