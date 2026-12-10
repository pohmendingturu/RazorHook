const TOKEN_KEY = 'razorhook_jwt_token';
const SESSION_KEY = 'razorhook_session';

export function getAuthToken() {
  return sessionStorage.getItem(TOKEN_KEY) || '';
}

export function saveAuthSession(token, user) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('razorhook_admin_session');
}

export function clearAuthSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem('razorhook_admin_session');
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('razorhook_admin_session');
}

async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  let response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch {
    throw new Error('Server Rust belum aktif. Jalankan "cargo run" di folder server/.');
  }

  const rawText = await response.text();
  let data = null;
  try {
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/verify-code')
    ) {
      clearAuthSession();
    }
    throw new Error(data?.error || rawText || `Permintaan gagal (${response.status})`);
  }

  return data;
}

export function loginAdmin(email, password) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: String(email || ''),
      password: String(password || '')
    })
  });
}

export function verifyAdminCode(preAuthToken, code) {
  return apiRequest('/api/auth/verify-code', {
    method: 'POST',
    body: JSON.stringify({
      preAuthToken: String(preAuthToken || ''),
      code: String(code || '')
    })
  });
}

export function fetchCurrentAdmin() {
  return apiRequest('/api/auth/me');
}

export function fetchAnimations() {
  return apiRequest('/api/animations');
}

export function seedInitialAnimations(items) {
  return apiRequest('/api/animations/seed', {
    method: 'POST',
    body: JSON.stringify({ items })
  });
}

export function createAnimation(item) {
  return apiRequest('/api/animations', {
    method: 'POST',
    body: JSON.stringify(item)
  });
}

export function updateAnimation(id, item) {
  return apiRequest(`/api/animations/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(item)
  });
}

export function deleteAnimation(id) {
  return apiRequest(`/api/animations/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}

export function importAnimationsBulk(items) {
  return apiRequest('/api/animations/import', {
    method: 'POST',
    body: JSON.stringify({ items })
  });
}