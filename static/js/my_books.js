// My books: borrowing history with renew, and my place in the reservation queues

const rows = document.getElementById('rows');
const resRows = document.getElementById('resRows');

async function load() {
  try {
    const [list, reservations] = await Promise.all([api('/borrowings'), api('/reservations')]);
    drawBorrowings(list);
    drawReservations(reservations);
  } catch (err) {
    rows.innerHTML = '<tr><td colspan="6" class="empty">' + esc(err.message) + '</td></tr>';
  }
}

function drawBorrowings(list) {
  if (!list.length) {
    rows.innerHTML = '<tr><td colspan="6" class="empty">You have not requested any book yet. Go to the hall and pick one.</td></tr>';
    return;
  }
  rows.innerHTML = list.map(b => {
    let action = '';
    if (b.status === 'Borrowed' && b.renewal_count === 0 && !b.is_overdue) {
      action = '<button class="btn ghost small" data-renew="' + b.borrow_id + '">Renew +7 days</button>';
    } else if (b.status === 'Borrowed') {
      action = '<span class="who">Renewed</span>';
    }
    return '<tr><td><b>' + esc(b.title) + '</b><div class="who">' + esc(b.author) + '</div></td>' +
      '<td>' + fmtDate(b.borrow_date) + '</td>' +
      '<td>' + fmtDate(b.due_date) + '</td>' +
      '<td>' + fmtDate(b.return_date) + '</td>' +
      '<td>' + statusBadge(b) + '</td>' +
      '<td><div class="row-actions">' + action + '</div></td></tr>';
  }).join('');
  rows.querySelectorAll('[data-renew]').forEach(btn => {
    btn.onclick = () => run(() => api('/borrowings/' + btn.dataset.renew + '/renew', { method: 'POST' }));
  });
}

function drawReservations(list) {
  if (!list.length) {
    resRows.innerHTML = '<tr><td colspan="5" class="empty">No reservations. You can reserve a book when it has no copies left.</td></tr>';
    return;
  }
  resRows.innerHTML = list.map(r => {
    const waiting = r.status === 'Waiting';
    const statusClass = waiting ? 'Pending' : (r.status === 'Fulfilled' ? 'Borrowed' : 'Returned');
    return '<tr><td><b>' + esc(r.title) + '</b><div class="who">' + esc(r.author) + '</div></td>' +
      '<td>' + fmtDate(r.reserved_at) + '</td>' +
      '<td>' + (waiting ? '#' + r.position : '-') + '</td>' +
      '<td><span class="badge ' + statusClass + '">' + r.status + '</span></td>' +
      '<td><div class="row-actions">' + (waiting ? '<button class="btn danger small" data-cancel="' + r.reservation_id + '">Leave queue</button>' : '') + '</div></td></tr>';
  }).join('');
  resRows.querySelectorAll('[data-cancel]').forEach(btn => {
    btn.onclick = () => run(() => api('/reservations/' + btn.dataset.cancel + '/cancel', { method: 'POST' }));
  });
}

async function run(fn) {
  try {
    const res = await fn();
    toast(res.message);
  } catch (err) {
    toast(err.message, 'error');
  }
  load();
}

load();
