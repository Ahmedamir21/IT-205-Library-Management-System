// Reading hall: floor plan -> zoom into a section -> pick a book from the shelf

const svg = document.getElementById('overview');
const shelfView = document.getElementById('shelfView');
const shelvesEl = document.getElementById('shelves');
const detail = document.getElementById('detail');
const detailIn = document.getElementById('detailIn');

let categories = [];
let allBooks = [];
let myActive = new Set();      // book ids the member already holds (member only)
let myWaiting = new Map();     // book id -> reservation the member is waiting in
let members = [];              // librarian only
let selected = null;           // selected book
let currentView = { type: 'hall' };
let searchTimer = null;
let searchSeq = 0;

const SPINE_COLORS = [
  ['#1f6f5c', '#d9f5ea'], ['#c98a2b', '#2b1a03'], ['#2d4f7c', '#e4eefb'],
  ['#8a3b3b', '#fbe6e6'], ['#4d7a3a', '#e9f6e1'], ['#6b4f8a', '#efe6fa'],
  ['#d8c9a3', '#33290f'], ['#2a8a8a', '#e0f7f7'],
];

// ---------- loading ----------

async function loadAll() {
  const calls = [api('/categories'), api('/books')];
  if (ROLE === 'member') calls.push(api('/borrowings'), api('/reservations'));
  else calls.push(api('/members'));
  const [cats, books, extra, queue] = await Promise.all(calls);
  categories = cats;
  allBooks = books;
  if (ROLE === 'member') {
    myActive = new Set(extra.filter(b => b.status === 'Pending' || b.status === 'Borrowed').map(b => b.book_id));
    myWaiting = new Map(queue.filter(r => r.status === 'Waiting').map(r => [r.book_id, r]));
  } else {
    members = extra;
  }
  const totalCopies = books.reduce((s, b) => s + b.available_copies, 0);
  document.getElementById('chips').textContent =
    books.length + ' books · ' + categories.length + ' sections · ' + totalCopies + ' copies on the shelves';
}

// ---------- floor plan ----------

function drawHall() {
  const cx = 500, cy = 290, rx = 440, ry = 215;
  let h = '';
  h += '<defs><radialGradient id="floor" cx="50%" cy="50%" r="50%">' +
       '<stop offset="0%" stop-color="#17382e"/><stop offset="100%" stop-color="#08100e"/></radialGradient></defs>';
  h += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#floor)" stroke="#264a3e" stroke-width="2"/>';
  for (let i = 1; i <= 3; i++) {
    h += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (rx - i * 70) + '" ry="' + (ry - i * 34) +
         '" fill="none" stroke="#1d3a31" stroke-dasharray="4 8"/>';
  }
  // light lines from the middle
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    h += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(a) * rx * 1.02) + '" y2="' +
         (cy + Math.sin(a) * ry * 1.02) + '" stroke="#2f6b58" stroke-opacity=".28"/>';
  }
  h += '<circle cx="' + cx + '" cy="' + cy + '" r="44" fill="#0d1a16" stroke="#35d6a4" stroke-opacity=".6"/>';
  h += '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" class="hint-text" style="font-size:11px">Desk</text>';
  h += '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" class="hint-text" style="font-size:9px">Librarian</text>';

  const n = categories.length;
  categories.forEach((c, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx * 0.68 - 90;
    const y = cy + Math.sin(a) * ry * 0.72 - 36;
    const books = allBooks.filter(b => b.category_id === c.category_id);
    const total = books.reduce((s, b) => s + b.total_copies, 0);
    const free = books.reduce((s, b) => s + b.available_copies, 0);
    const ratio = total ? free / total : 0;
    h += '<g class="section' + (ratio < 0.4 ? ' low' : '') + '" data-id="' + c.category_id + '" transform="translate(' + x + ',' + y + ')">' +
         '<rect class="card" width="180" height="72" rx="14"/>' +
         '<text class="name" x="16" y="28">' + esc(c.name) + '</text>' +
         '<text class="count" x="16" y="46">' + books.length + ' books · ' + free + ' of ' + total + ' copies free</text>' +
         '<rect class="bar-bg" x="16" y="56" width="148" height="4" rx="2"/>' +
         '<rect class="bar" x="16" y="56" width="' + (148 * ratio) + '" height="4" rx="2"/>' +
         '<title>Open ' + esc(c.name) + '</title></g>';
  });
  h += '<text x="500" y="548" text-anchor="middle" class="hint-text">Click a section to walk in</text>';
  svg.innerHTML = h;

  svg.querySelectorAll('.section').forEach(g => {
    g.onclick = () => openSection(Number(g.dataset.id), g);
  });
}

function openSection(categoryId, node) {
  const box = node.getBoundingClientRect();
  const stage = document.getElementById('stage').getBoundingClientRect();
  const ox = ((box.left + box.width / 2 - stage.left) / stage.width) * 100;
  const oy = ((box.top + box.height / 2 - stage.top) / stage.height) * 100;
  svg.style.transformOrigin = ox + '% ' + oy + '%';
  svg.classList.add('zoom');                       // zoom animation
  const cat = categories.find(c => c.category_id === categoryId);
  setTimeout(() => {
    showShelves(cat.name, allBooks.filter(b => b.category_id === categoryId), { type: 'section', id: categoryId });
  }, 520);
}

// ---------- shelves ----------

function spineStyle(b) {
  const [bg, fg] = SPINE_COLORS[b.book_id % SPINE_COLORS.length];
  const height = 190 + ((b.book_id * 37) % 70);
  const width = 44 + Math.min(30, Math.round(b.title.length));
  return 'background:' + bg + ';color:' + fg + ';height:' + height + 'px;width:' + width + 'px';
}

function showShelves(title, books, view) {
  currentView = view;
  svg.classList.add('gone');
  shelfView.classList.add('show');
  document.getElementById('shelfTitle').textContent = title;
  document.getElementById('shelfCount').textContent = books.length + (books.length === 1 ? ' book' : ' books');
  if (!books.length) {
    shelvesEl.innerHTML = '<div class="empty">No books found here.</div>';
    return;
  }
  const perRow = window.innerWidth < 760 ? 5 : 9;
  let html = '';
  for (let i = 0; i < books.length; i += perRow) {
    html += '<div class="shelf-row"><div class="shelf-books">';
    books.slice(i, i + perRow).forEach(b => {
      html += '<button class="spine' + (b.available_copies === 0 ? ' out' : '') +
              (selected && selected.book_id === b.book_id ? ' sel' : '') +
              '" data-id="' + b.book_id + '" style="' + spineStyle(b) + '" title="' + esc(b.title) + ' - ' + esc(b.author) + '">' +
              '<span class="t">' + esc(b.title) + '</span><small>' + b.available_copies + '/' + b.total_copies + '</small></button>';
    });
    html += '</div></div>';
  }
  shelvesEl.innerHTML = html;
  shelvesEl.querySelectorAll('.spine').forEach(btn => {
    btn.onclick = () => selectBook(Number(btn.dataset.id));
  });
}

function backToHall() {
  searchSeq++;
  closeDetail();
  shelfView.classList.remove('show');
  svg.classList.remove('gone');
  void svg.getBoundingClientRect();
  svg.classList.remove('zoom');
  currentView = { type: 'hall' };
  document.getElementById('search').value = '';
}

// ---------- detail bar ----------

function selectBook(id) {
  selected = allBooks.find(b => b.book_id === id);
  shelvesEl.querySelectorAll('.spine').forEach(s => s.classList.toggle('sel', Number(s.dataset.id) === id));
  renderDetail();
  detail.classList.add('open');
}

function closeDetail() {
  detail.classList.remove('open');
  selected = null;
  shelvesEl.querySelectorAll('.spine.sel').forEach(s => s.classList.remove('sel'));
}

function renderDetail() {
  const b = selected;
  if (!b) return;
  let dots = '';
  for (let i = 0; i < b.total_copies; i++) {
    dots += '<span class="dot' + (i < b.available_copies ? ' free' : '') + '"></span>';
  }
  let action = '';
  if (ROLE === 'member') {
    if (myActive.has(b.book_id)) {
      action = '<button class="btn" disabled>You already have this book</button>';
    } else if (myWaiting.has(b.book_id)) {
      const r = myWaiting.get(b.book_id);
      action = '<button class="btn" disabled>You are number ' + r.position + ' in the queue</button>' +
               '<button class="btn ghost small" id="leaveBtn">Leave the queue</button>';
    } else if (b.available_copies === 0) {
      action = '<button class="btn amber" id="reserveBtn">Reserve this book</button>' +
               '<div class="note">No copies left. You will get the next returned copy, in queue order.</div>';
    } else {
      action = '<button class="btn" id="borrowBtn">Request to borrow</button>' +
               '<div class="note">Collect it from the library after the librarian approves.</div>';
    }
  } else {
    const opts = members.map(m => '<option value="' + m.member_id + '">' + esc(m.full_name) + '</option>').join('');
    action = '<select id="memberSel">' + opts + '</select>' +
             '<button class="btn amber" id="directBtn"' + (b.available_copies === 0 ? ' disabled' : '') + '>Record borrow</button>';
  }
  detailIn.innerHTML =
    '<div><h4>' + esc(b.title) + '</h4><div class="meta">' + esc(b.author) + ' · ISBN ' + esc(b.isbn) + ' · ' + esc(b.category) + '</div></div>' +
    '<div><div class="dots">' + dots + '</div><div class="avail">' + b.available_copies + ' of ' + b.total_copies + ' copies available</div></div>' +
    '<div class="act">' + action + '</div>';

  const borrowBtn = document.getElementById('borrowBtn');
  if (borrowBtn) borrowBtn.onclick = () => doBorrow(borrowBtn);
  const directBtn = document.getElementById('directBtn');
  if (directBtn) directBtn.onclick = () => doDirect(directBtn);
  const reserveBtn = document.getElementById('reserveBtn');
  if (reserveBtn) reserveBtn.onclick = () => doReserve(reserveBtn);
  const leaveBtn = document.getElementById('leaveBtn');
  if (leaveBtn) leaveBtn.onclick = () => doLeaveQueue(leaveBtn);
}

async function afterChange() {
  const id = selected ? selected.book_id : null;
  await loadAll();
  if (currentView.type === 'section') {
    const cat = categories.find(c => c.category_id === currentView.id);
    showShelves(cat.name, allBooks.filter(b => b.category_id === currentView.id), currentView);
  } else if (currentView.type === 'search') {
    await runSearch(currentView.q);
  }
  drawHall();
  if (id) selectBook(id);
}

async function doBorrow(btn) {
  btn.disabled = true;                      // stops double clicks
  try {
    const res = await api('/borrow', { method: 'POST', body: { book_id: selected.book_id } });
    toast(res.message);
  } catch (err) {
    toast(err.message, 'error');
  }
  await afterChange();
}

async function doReserve(btn) {
  btn.disabled = true;
  try {
    const res = await api('/reserve', { method: 'POST', body: { book_id: selected.book_id } });
    toast(res.message);
  } catch (err) {
    toast(err.message, 'error');
  }
  await afterChange();
}

async function doLeaveQueue(btn) {
  btn.disabled = true;
  try {
    const res = await api('/reservations/' + myWaiting.get(selected.book_id).reservation_id + '/cancel', { method: 'POST' });
    toast(res.message);
  } catch (err) {
    toast(err.message, 'error');
  }
  await afterChange();
}

async function doDirect(btn) {
  btn.disabled = true;
  try {
    const res = await api('/borrow/direct', { method: 'POST', body: {
      book_id: selected.book_id,
      member_id: document.getElementById('memberSel').value,
    }});
    toast(res.message);
  } catch (err) {
    toast(err.message, 'error');
  }
  await afterChange();
}

// ---------- search ----------

async function runSearch(q) {
  const seq = ++searchSeq;
  try {
    const books = await api('/books?q=' + encodeURIComponent(q));
    if (seq !== searchSeq) return; // an older request finished late, ignore it
    currentView = { type: 'search', q: q };
    // results come from the server, so keep allBooks in sync and selectable
    books.forEach(b => {
      const i = allBooks.findIndex(x => x.book_id === b.book_id);
      if (i >= 0) allBooks[i] = b; else allBooks.push(b);
    });
    showShelves('Results for "' + q + '"', books, currentView);
  } catch (err) {
    if (seq !== searchSeq) return;
    toast(err.message, 'error');
  }
}

document.getElementById('search').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  const q = e.target.value.trim();
  searchTimer = setTimeout(() => {
    if (!q) { backToHall(); return; }
    closeDetail();
    runSearch(q);
  }, 250);
});

document.getElementById('backBtn').onclick = backToHall;
document.getElementById('closeDetail').onclick = closeDetail;

loadAll().then(drawHall).catch(err => toast(err.message, 'error'));
