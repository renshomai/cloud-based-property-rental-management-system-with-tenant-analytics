/* PropRMS — Auth Utilities */

const TOKEN_KEY = 'prms_token';
const ROLE_KEY  = 'prms_role';
const USER_KEY  = 'prms_user';

function saveSession(token, role, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(ROLE_KEY,  role);
  localStorage.setItem(USER_KEY,  JSON.stringify(user));
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function getRole() {
  return localStorage.getItem(ROLE_KEY);
}

function getUser() {
  const u = localStorage.getItem(USER_KEY);
  if (!u) return null;
  try {
    return JSON.parse(u);
  } catch (err) {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

function parseJwt(token) {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const decoded = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decodeURIComponent(decoded.split('').map((c) => '%'+('00'+c.charCodeAt(0).toString(16)).slice(-2)).join('')));
  } catch (err) {
    return null;
  }
}

function isTokenValid(token) {
  if (!token) return false;
  const payload = parseJwt(token);
  if (!payload || typeof payload.exp !== 'number') return false;
  const now = Math.floor(Date.now() / 1000);
  return payload.exp > now;
}

function isLoggedIn() {
  const token = getToken();
  return !!token && isTokenValid(token);
}

function requireRole(...allowed) {
  const token = getToken();
  const role = getRole();
  if (!token || !isTokenValid(token) || !role) {
    logout();
    return false;
  }
  if (allowed.length && !allowed.includes(role)) {
    logout();
    return false;
  }
  return true;
}

function redirectAfterLogin(role) {
  const map = {
    property_manager: '/manager',
    system_admin:     '/manager',
    tenant:           '/tenant',
  };

  if (!role || !map[role]) {
    logout();
    return;
  }

  window.location.href = map[role];
}

function logout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);
  localStorage.removeItem(USER_KEY);
  window.location.href = '/login';
}
