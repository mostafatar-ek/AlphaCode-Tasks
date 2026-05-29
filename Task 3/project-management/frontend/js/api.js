const API = 'http://localhost:5000/api';

function getToken() { return localStorage.getItem('pm_token'); }
function getUser()  { try { return JSON.parse(localStorage.getItem('pm_user')); } catch { return null; } }
function setAuth(t, u) { localStorage.setItem('pm_token', t); localStorage.setItem('pm_user', JSON.stringify(u)); }
function clearAuth() { localStorage.removeItem('pm_token'); localStorage.removeItem('pm_user'); }
function logout() { clearAuth(); location.href = '/login.html'; }

async function request(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  const token = getToken();
  if (token) opts.headers['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const api = {
  auth: {
    register: b => request('POST', '/auth/register', b),
    login:    b => request('POST', '/auth/login', b),
    me:       () => request('GET', '/auth/me'),
  },
  projects: {
    list:         ()      => request('GET',    '/projects'),
    create:       b       => request('POST',   '/projects', b),
    get:          id      => request('GET',    `/projects/${id}`),
    update:       (id, b) => request('PUT',    `/projects/${id}`, b),
    delete:       id      => request('DELETE', `/projects/${id}`),
    addMember:    (id, b) => request('POST',   `/projects/${id}/members`, b),
    removeMember: (id, u) => request('DELETE', `/projects/${id}/members/${u}`),
    createTask:   (id, b) => request('POST',   `/projects/${id}/tasks`, b),
  },
  tasks: {
    get:           id          => request('GET',    `/tasks/${id}`),
    update:        (id, b)     => request('PUT',    `/tasks/${id}`, b),
    delete:        id          => request('DELETE', `/tasks/${id}`),
    addComment:    (id, b)     => request('POST',   `/tasks/${id}/comments`, b),
    deleteComment: (tid, cid)  => request('DELETE', `/tasks/${tid}/comments/${cid}`),
  },
  notifications: {
    list:       () => request('GET', '/notifications'),
    markRead:   id => request('PUT', `/notifications/${id}/read`),
    markAllRead: () => request('PUT', '/notifications/read-all'),
  },
  users: { search: q => request('GET', `/users/search?q=${encodeURIComponent(q)}`) },
};

// Avatar
const AVATAR_COLORS = ['#5b6af0','#ec4899','#f59e0b','#10b981','#06b6d4','#8b5cf6','#ef4444','#84cc16'];
function avatarHTML(name, size = 36) {
  const initial = (name || '?')[0].toUpperCase();
  const color = AVATAR_COLORS[(name || '?').charCodeAt(0) % AVATAR_COLORS.length];
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:${Math.round(size*.4)}px;flex-shrink:0">${initial}</div>`;
}

function relTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function escHtml(s) {
  if (!s) return '';
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
}

function showToast(message, type = 'info') {
  let c = document.getElementById('toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toast-container';
    c.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;display:flex;flex-direction:column;gap:8px';
    document.body.appendChild(c);
  }
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = message;
  c.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 4000);
}

let _notifSocket = null;
function initSocket(callbacks = {}) {
  if (typeof io === 'undefined') return null;
  const socket = io();
  _notifSocket = socket;
  const token = getToken();
  if (token) socket.emit('auth', token);
  if (callbacks.onNotification) socket.on('notification', callbacks.onNotification);
  if (callbacks.onTaskCreated)  socket.on('task:created',  callbacks.onTaskCreated);
  if (callbacks.onTaskUpdated)  socket.on('task:updated',  callbacks.onTaskUpdated);
  if (callbacks.onTaskDeleted)  socket.on('task:deleted',  callbacks.onTaskDeleted);
  if (callbacks.onCommentAdded)   socket.on('comment:added',   callbacks.onCommentAdded);
  if (callbacks.onCommentDeleted) socket.on('comment:deleted', callbacks.onCommentDeleted);
  return socket;
}

// Notification bell setup — call on any page that has id="notifBell" and id="notifBadge"
async function setupNotifBell() {
  const bell = document.getElementById('notifBell');
  const badge = document.getElementById('notifBadge');
  const panel = document.getElementById('notifPanel');
  if (!bell) return;

  async function refreshBadge() {
    try {
      const { unread } = await api.notifications.list();
      badge.textContent = unread || '';
      badge.style.display = unread ? 'flex' : 'none';
    } catch {}
  }
  refreshBadge();

  // Socket real-time update
  const sock = initSocket({
    onNotification: data => {
      showToast(data.message);
      refreshBadge();
    }
  });

  bell.addEventListener('click', async e => {
    e.stopPropagation();
    panel.classList.toggle('open');
    if (panel.classList.contains('open')) {
      panel.innerHTML = '<p style="padding:12px;color:var(--muted);font-size:.85rem">Loading…</p>';
      try {
        const { notifications } = await api.notifications.list();
        if (!notifications.length) {
          panel.innerHTML = '<p style="padding:16px;color:var(--muted);font-size:.85rem;text-align:center">No notifications</p>';
        } else {
          panel.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--border)">
              <strong style="font-size:.9rem">Notifications</strong>
              <button onclick="markAllRead()" style="font-size:.78rem;color:var(--primary);border:none;background:none;cursor:pointer">Mark all read</button>
            </div>` +
            notifications.map(n => `
              <div class="notif-item ${n.read ? '' : 'unread'}" onclick="openNotif('${n.id}','${n.link||''}')">
                <div class="notif-msg">${escHtml(n.message)}</div>
                <div class="notif-time">${relTime(n.created_at)}</div>
              </div>`).join('');
        }
        await api.notifications.markAllRead();
        badge.style.display = 'none';
        badge.textContent = '';
      } catch (err) { panel.innerHTML = `<p style="padding:12px;color:red;font-size:.85rem">${err.message}</p>`; }
    }
  });
  document.addEventListener('click', () => panel.classList.remove('open'));
}

function openNotif(id, link) {
  if (link) location.href = link;
}
async function markAllRead() {
  await api.notifications.markAllRead();
  document.getElementById('notifBadge').style.display = 'none';
  document.getElementById('notifPanel').classList.remove('open');
}
