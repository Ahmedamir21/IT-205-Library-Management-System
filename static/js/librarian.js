// Librarian panel: one page, tabs switch the content

const view = document.getElementById('view');
let tab = 'overview';
let cats = [];
let editingBookId = null;

document.getElementById('tabs').onclick = (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  tab = btn.dataset.tab;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b === btn));
  render();
};

async function render() {
  view.innerHTML = '<div class="empty">Loading...</div>';
  try {
    if (tab === 'overview') await renderOverview();
    if (tab === 'requests') await renderRequests();
    if (tab === 'loans') await renderLoans();
    if (tab === 'queue') await renderQueue();
    if (tab === 'books') await renderBooks();
    if (tab === 'categories') await renderCategories();
    if (tab === 'members') await renderMembers();
    refreshPendingCount();
  } catch (err) {
    view.innerHTML = '<div class="empty">' + esc(err.message) + '</div>';
  }
}

async function refreshPendingCount() {
  try {
    const d = await api('/dashboard');
    document.getElementById('pendingCount').textContent = d.pending ? '(' + d.pending + ')' : '';
  } catch (e) { /* not important */ }
}

// run an action, show the server message, redraw
async function act(fn) {
  try {
    const res = await fn();
    toast((res && res.message) || 'Done');
  } catch (err) {
    toast(err.message, 'error');
  }
  render();
}

// ---------- overview ----------

async function renderOverview() {
  const [d, loans] = await Promise.all([api('/dashboard'), api('/borrowings?status=Borrowed')]);
  const overdue = loans.filter(l => l.is_overdue);
  view.innerHTML =
    '<div class="tiles">' +
    tile(d.books, 'Books') + tile(d.total_copies, 'Total copies') + tile(d.available_copies, 'Available copies') +
    tile(d.borrowed, 'Borrowed now') + tile(d.pending, 'Pending requests', d.pending > 0) +
    tile(d.overdue, 'Overdue', d.overdue > 0) + tile(d.waiting, 'Waiting in queues') + tile(d.members, 'Members') + '</div>' +
    '<div class="card"><h3 style="margin-top:0;font-weight:400">Overdue books</h3>' +
    (overdue.length
      ? '<table><thead><tr><th>Book</th><th>Member</th><th>Due</th></tr></thead><tbody>' +
        overdue.map(l => '<tr><td>' + esc(l.title) + '</td><td>' + esc(l.member_name) + '</td><td>' + fmtDate(l.due_date) + '</td></tr>').join('') +
        '</tbody></table>'
      : '<div class="empty">Nothing is overdue.</div>') + '</div>';
}

function tile(n, label, warn) {
  return '<div class="tile' + (warn ? ' warn' : '') + '"><div class="num">' + n + '</div><div class="lbl">' + label + '</div></div>';
}

// ---------- requests (pending) ----------

async function renderRequests() {
  const list = await api('/borrowings?status=Pending');
  view.innerHTML = '<div class="card">' + (list.length
    ? '<table><thead><tr><th>Book</th><th>Member</th><th>Requested</th><th></th></tr></thead><tbody>' +
      list.map(b => '<tr><td><b>' + esc(b.title) + '</b></td><td>' + esc(b.member_name) + '</td><td>' + fmtDate(b.borrow_date) + '</td>' +
        '<td><div class="row-actions">' +
        '<button class="btn small" data-approve="' + b.borrow_id + '">Approve</button>' +
        '<button class="btn danger small" data-reject="' + b.borrow_id + '">Reject</button></div></td></tr>').join('') +
      '</tbody></table>'
    : '<div class="empty">No pending requests.</div>') + '</div>';
  view.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => act(() => api('/borrowings/' + b.dataset.approve + '/approve', { method: 'POST' })));
  view.querySelectorAll('[data-reject]').forEach(b => b.onclick = () => act(() => api('/borrowings/' + b.dataset.reject + '/reject', { method: 'POST' })));
}

// ---------- on loan ----------

async function renderLoans() {
  const list = await api('/borrowings?status=Borrowed');
  view.innerHTML = '<div class="card">' + (list.length
    ? '<table><thead><tr><th>Book</th><th>Member</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>' +
      list.map(b => '<tr><td><b>' + esc(b.title) + '</b></td><td>' + esc(b.member_name) + '</td><td>' + fmtDate(b.due_date) + '</td>' +
        '<td>' + statusBadge(b) + '</td>' +
        '<td><div class="row-actions"><button class="btn small" data-return="' + b.borrow_id + '">Record return</button></div></td></tr>').join('') +
      '</tbody></table>'
    : '<div class="empty">No books are on loan.</div>') + '</div>';
  view.querySelectorAll('[data-return]').forEach(b => b.onclick = () => act(() => api('/borrowings/' + b.dataset.return + '/return', { method: 'POST' })));
}

// ---------- reservation queues ----------

async function renderQueue() {
  const list = await api('/reservations');
  view.innerHTML = '<div class="card">' + (list.length
    ? '<table><thead><tr><th>Book</th><th>Member</th><th>Reserved</th><th>Position</th></tr></thead><tbody>' +
      list.map(r => '<tr><td><b>' + esc(r.title) + '</b></td><td>' + esc(r.member_name) + '</td><td>' + fmtDate(r.reserved_at) + '</td><td>#' + r.position + '</td></tr>').join('') +
      '</tbody></table><p class="who" style="margin:12px 4px 0">When a copy comes back, the first member in the queue gets a Pending request for it.</p>'
    : '<div class="empty">Nobody is waiting for a book.</div>') + '</div>';
}

// ---------- books ----------

async function renderBooks() {
  const [books, c] = await Promise.all([api('/books'), api('/categories')]);
  cats = c;
  view.innerHTML = '<div class="toolbar"><div class="grow"></div><button class="btn" id="addBook">Add book</button></div>' +
    '<div class="card"><table><thead><tr><th>Title</th><th>Author</th><th>ISBN</th><th>Category</th><th>Copies</th><th></th></tr></thead><tbody>' +
    books.map(b => '<tr><td><b>' + esc(b.title) + '</b></td><td>' + esc(b.author) + '</td><td>' + esc(b.isbn) + '</td><td>' + esc(b.category) + '</td>' +
      '<td>' + b.available_copies + ' / ' + b.total_copies + '</td>' +
      '<td><div class="row-actions"><button class="btn ghost small" data-edit="' + b.book_id + '">Edit</button>' +
      '<button class="btn danger small" data-del="' + b.book_id + '">Delete</button></div></td></tr>').join('') +
    '</tbody></table></div>';
  document.getElementById('addBook').onclick = () => openBookDialog(null);
  view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openBookDialog(books.find(x => x.book_id == b.dataset.edit)));
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const book = books.find(x => x.book_id == b.dataset.del);
    if (confirm('Delete "' + book.title + '"?')) act(async () => { await api('/books/' + book.book_id, { method: 'DELETE' }); return { message: 'Book deleted' }; });
  });
}

const bookDlg = document.getElementById('bookDlg');

function openBookDialog(book) {
  editingBookId = book ? book.book_id : null;
  document.getElementById('bookDlgTitle').textContent = book ? 'Edit book' : 'Add book';
  document.getElementById('f-title').value = book ? book.title : '';
  document.getElementById('f-author').value = book ? book.author : '';
  document.getElementById('f-isbn').value = book ? book.isbn : '';
  document.getElementById('f-total').value = book ? book.total_copies : 1;
  document.getElementById('f-cat').innerHTML = cats.map(c =>
    '<option value="' + c.category_id + '"' + (book && book.category_id === c.category_id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
  document.getElementById('bookMsg').textContent = '';
  bookDlg.showModal();
}

document.getElementById('bookCancel').onclick = () => bookDlg.close();
document.getElementById('bookForm').onsubmit = async (e) => {
  e.preventDefault();
  const payload = {
    title: document.getElementById('f-title').value,
    author: document.getElementById('f-author').value,
    isbn: document.getElementById('f-isbn').value,
    total_copies: document.getElementById('f-total').value,
    category_id: document.getElementById('f-cat').value,
  };
  try {
    if (editingBookId) await api('/books/' + editingBookId, { method: 'PUT', body: payload });
    else await api('/books', { method: 'POST', body: payload });
    bookDlg.close();
    toast(editingBookId ? 'Book updated' : 'Book added');
    render();
  } catch (err) {
    document.getElementById('bookMsg').textContent = err.message;
  }
};

// ---------- categories ----------

async function renderCategories() {
  const list = await api('/categories');
  view.innerHTML =
    '<div class="toolbar"><input id="newCat" placeholder="New category name" style="max-width:280px"><button class="btn" id="addCat">Add category</button></div>' +
    '<div class="card"><table><thead><tr><th>Name</th><th>Books</th><th></th></tr></thead><tbody>' +
    list.map(c => '<tr><td><b>' + esc(c.name) + '</b></td><td>' + c.book_count + '</td>' +
      '<td><div class="row-actions"><button class="btn ghost small" data-rename="' + c.category_id + '">Rename</button>' +
      '<button class="btn danger small" data-delcat="' + c.category_id + '">Delete</button></div></td></tr>').join('') +
    '</tbody></table></div>';
  document.getElementById('addCat').onclick = () => {
    const name = document.getElementById('newCat').value;
    act(async () => { await api('/categories', { method: 'POST', body: { name } }); return { message: 'Category added' }; });
  };
  view.querySelectorAll('[data-rename]').forEach(b => b.onclick = () => {
    const c = list.find(x => x.category_id == b.dataset.rename);
    const name = prompt('New name for "' + c.name + '"', c.name);
    if (name !== null) act(async () => { await api('/categories/' + c.category_id, { method: 'PUT', body: { name } }); return { message: 'Category renamed' }; });
  });
  view.querySelectorAll('[data-delcat]').forEach(b => b.onclick = () => {
    const c = list.find(x => x.category_id == b.dataset.delcat);
    if (confirm('Delete category "' + c.name + '"?')) act(async () => { await api('/categories/' + c.category_id, { method: 'DELETE' }); return { message: 'Category deleted' }; });
  });
}

// ---------- members + direct borrow ----------

async function renderMembers() {
  const [members, books] = await Promise.all([api('/members'), api('/books')]);
  view.innerHTML =
    '<div class="card" style="margin-bottom:18px"><h3 style="margin-top:0;font-weight:400">Record a borrow for a member at the desk</h3>' +
    '<div class="form-row"><div><label>Member</label><select id="dMember">' +
    members.map(m => '<option value="' + m.member_id + '">' + esc(m.full_name) + '</option>').join('') + '</select></div>' +
    '<div><label>Book</label><select id="dBook">' +
    books.map(b => '<option value="' + b.book_id + '"' + (b.available_copies === 0 ? ' disabled' : '') + '>' + esc(b.title) + ' (' + b.available_copies + ' left)</option>').join('') +
    '</select></div><div></div><button class="btn amber" id="dGo">Record borrow</button></div></div>' +
    '<div class="card"><table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th></tr></thead><tbody>' +
    members.map(m => '<tr><td><b>' + esc(m.full_name) + '</b></td><td>' + esc(m.email) + '</td><td>' + esc(m.phone || '-') + '</td><td>' + fmtDate(m.join_date) + '</td></tr>').join('') +
    '</tbody></table></div>';
  document.getElementById('dGo').onclick = () => act(() => api('/borrow/direct', { method: 'POST', body: {
    member_id: document.getElementById('dMember').value,
    book_id: document.getElementById('dBook').value,
  }}));
}

render();
