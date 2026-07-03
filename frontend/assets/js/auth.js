/* PropRMS — Auth Utilities */

const TOKEN_KEY = 'prms_token';
const ROLE_KEY  = 'prms_role';
const USER_KEY  = 'prms_user';

function saveSession(token, role, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(ROLE_KEY,  role);
  localStorage.setItem(USER_KEY,  JSON.stringify(user));
}

function getToken()   { return localStorage.getItem(TOKEN_KEY); }
function getRole()    { return localStorage.getItem(ROLE_KEY); }
function getUser()    { const u = localStorage.getItem(USER_KEY); return u ? JSON.parse(u) : null; }
function isLoggedIn() { return !!getToken(); }

function requireRole(...allowed) {
  if (!isLoggedIn()) { window.location.href = '/login.html'; return false; }
  if (allowed.length && !allowed.includes(getRole())) {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}

function redirectAfterLogin(role) {
  const map = {
    property_manager: '/manager/dashboard.html',
    system_admin:     '/manager/dashboard.html',
    tenant:           '/tenant/dashboard.html',
  };
  window.location.href = map[role] || '/login.html';
}

function logout() {
  if (!confirm('Are you sure you want to sign out?')) return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);
  localStorage.removeItem(USER_KEY);
  window.location.href = '/login.html';
}
