(async function () {
  const rows = document.getElementById('rows');
  try {
    const list = await api('/borrowings');
    if (!list.length) {
      rows.innerHTML = '<tr><td colspan="5" class="empty">You have not requested any book yet. Go to the hall and pick one.</td></tr>';
      return;
    }
    rows.innerHTML = list.map(b =>
      '<tr><td><b>' + esc(b.title) + '</b><div class="who">' + esc(b.author) + '</div></td>' +
      '<td>' + fmtDate(b.borrow_date) + '</td>' +
      '<td>' + fmtDate(b.due_date) + '</td>' +
      '<td>' + fmtDate(b.return_date) + '</td>' +
      '<td>' + statusBadge(b) + '</td></tr>'
    ).join('');
  } catch (err) {
    rows.innerHTML = '<tr><td colspan="5" class="empty">' + esc(err.message) + '</td></tr>';
  }
})();
