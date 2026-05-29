const API = 'http://localhost:3000/api';

function getToken() { return localStorage.getItem('token'); }
function getUser()  { const u = localStorage.getItem('user'); return u ? JSON.parse(u) : null; }
function setAuth(token, user) { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user)); }
function clearAuth() { localStorage.removeItem('token'); localStorage.removeItem('user'); }

async function request(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers };
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const api = {
  auth: {
    register: (body)  => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
    login:    (body)  => request('/auth/login',    { method: 'POST', body: JSON.stringify(body) }),
    me:       ()      => request('/auth/me'),
  },
  products: {
    list:    (params) => request('/products?' + new URLSearchParams(params || {})),
    get:     (id)     => request(`/products/${id}`),
    categories: ()    => request('/products/categories'),
  },
  cart: {
    get:    ()       => request('/cart'),
    add:    (body)   => request('/cart/add',    { method: 'POST', body: JSON.stringify(body) }),
    update: (body)   => request('/cart/update', { method: 'PUT',  body: JSON.stringify(body) }),
    remove: (pid)    => request(`/cart/remove/${pid}`, { method: 'DELETE' }),
    clear:  ()       => request('/cart/clear', { method: 'DELETE' }),
  },
  orders: {
    place:  (body)   => request('/orders',     { method: 'POST', body: JSON.stringify(body) }),
    list:   ()       => request('/orders'),
    get:    (id)     => request(`/orders/${id}`),
  },
};

// Update cart badge in navbar
async function refreshCartCount() {
  const badge = document.querySelector('.cart-count');
  if (!badge) return;
  if (!getToken()) { badge.textContent = '0'; return; }
  try {
    const { items } = await api.cart.get();
    badge.textContent = items.reduce((s, i) => s + i.quantity, 0);
  } catch { badge.textContent = '0'; }
}

// Render shared navbar
function renderNavbar() {
  const user = getUser();
  const nav = document.getElementById('navbar');
  if (!nav) return;
  nav.innerHTML = `
    <div class="logo"><a href="/index.html">Shop<span>Now</span></a></div>
    <nav class="nav-links">
      <a href="/index.html">Home</a>
      ${user ? `<a href="/orders.html">My Orders</a>` : ''}
      ${user ? `<span class="nav-user">Hi, ${user.name.split(' ')[0]}</span>` : ''}
      ${user ? `<button class="btn-logout" onclick="logout()">Logout</button>` : `<a href="/login.html">Login</a>`}
      <a href="/cart.html"><button class="cart-btn">&#128722; Cart <span class="cart-count">0</span></button></a>
    </nav>
  `;
  refreshCartCount();
}

function logout() {
  clearAuth();
  window.location.href = '/login.html';
}
