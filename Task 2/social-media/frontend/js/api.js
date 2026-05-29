const API = 'http://localhost:4000/api';

const getToken = () => localStorage.getItem('sm_token');
const getUser  = () => { const u = localStorage.getItem('sm_user'); return u ? JSON.parse(u) : null; };
const setAuth  = (token, user) => { localStorage.setItem('sm_token', token); localStorage.setItem('sm_user', JSON.stringify(user)); };
const clearAuth = () => { localStorage.removeItem('sm_token'); localStorage.removeItem('sm_user'); };

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };
  const res  = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const api = {
  auth: {
    register: b  => request('/auth/register', { method: 'POST', body: JSON.stringify(b) }),
    login:    b  => request('/auth/login',    { method: 'POST', body: JSON.stringify(b) }),
    me:       () => request('/auth/me'),
  },
  users: {
    get:       id => request(`/users/${id}`),
    update:    b  => request('/users/me', { method: 'PUT', body: JSON.stringify(b) }),
    follow:    id => request(`/users/${id}/follow`,    { method: 'POST' }),
    unfollow:  id => request(`/users/${id}/follow`,    { method: 'DELETE' }),
    followers: id => request(`/users/${id}/followers`),
    following: id => request(`/users/${id}/following`),
    search:    q  => request(`/users/search?q=${encodeURIComponent(q)}`),
  },
  posts: {
    feed:     ()  => request('/posts/feed'),
    explore:  ()  => request('/posts/explore'),
    byUser:   id  => request(`/posts/user/${id}`),
    create:   b   => request('/posts', { method: 'POST', body: JSON.stringify(b) }),
    delete:   id  => request(`/posts/${id}`, { method: 'DELETE' }),
    like:     id  => request(`/posts/${id}/like`, { method: 'POST' }),
    comments: id  => request(`/posts/${id}/comments`),
    addComment:   (id, b) => request(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify(b) }),
    deleteComment:(postId, cId) => request(`/posts/${postId}/comments/${cId}`, { method: 'DELETE' }),
  },
};

// ── Avatar helpers ──
const AVATAR_COLORS = ['#2563eb','#7c3aed','#db2777','#059669','#d97706','#dc2626','#0891b2'];
function avatarColor(name = '') { return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length]; }
function avatarHTML(name = '?', size = 36) {
  const bg = avatarColor(name);
  return `<div class="avatar" style="background:${bg};width:${size}px;height:${size}px;font-size:${Math.round(size/2.4)}px">${name[0].toUpperCase()}</div>`;
}

// ── Relative time ──
function relTime(iso) {
  const diff = (Date.now() - new Date(iso)) / 1000;
  if (diff < 60)   return `${Math.floor(diff)}s`;
  if (diff < 3600) return `${Math.floor(diff/60)}m`;
  if (diff < 86400)return `${Math.floor(diff/3600)}h`;
  return new Date(iso).toLocaleDateString('en-US', { month:'short', day:'numeric' });
}

function logout() { clearAuth(); window.location.href = '/login.html'; }
