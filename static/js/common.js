// helpers used by every page

async function api(path, options) {
  options = options || {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);   // do not wait forever
  let res;
  try {
    res = await fetch('/api' + path, {
      method: options.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (e) {
    const err = new Error('Cannot reach the server, check that it is running and try again');
    err.status = 0;
    throw err;
  } finally {
    clearTimeout(timer);
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (res.status === 401 && !location.pathname.startsWith('/login')) {
    location.href = '/login';
  }
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    err.status = res.status;
    throw err;
  }
  return data;
}

function toast(text, type) {
  let box = document.getElementById('toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' error' : '');
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusBadge(b) {
  let html = '<span class="badge ' + b.status + '">' + b.status + '</span>';
  if (b.is_overdue) html += '<span class="badge overdue">Overdue</span>';
  return html;
}

async function logout() {
  await api('/logout', { method: 'POST' });
  location.href = '/login';
}
