"""Data access tier: only SQL lives here, no business rules."""

# ---------- users ----------

def find_user_by_email(cur, role, email):
    if role == "librarian":
        cur.execute("SELECT librarian_id AS id, full_name, email, password_hash "
                    "FROM librarians WHERE email = %s", (email,))
    else:
        cur.execute("SELECT member_id AS id, full_name, email, password_hash "
                    "FROM members WHERE email = %s", (email,))
    return cur.fetchone()


def insert_member(cur, full_name, email, password_hash, phone):
    cur.execute(
        "INSERT INTO members (full_name, email, password_hash, phone) "
        "VALUES (%s, %s, %s, %s) RETURNING member_id AS id, full_name, email",
        (full_name, email, password_hash, phone),
    )
    return cur.fetchone()


def list_members(cur):
    cur.execute("SELECT member_id, full_name, email, phone, join_date "
                "FROM members ORDER BY full_name")
    return cur.fetchall()


def get_member(cur, member_id):
    cur.execute("SELECT member_id, full_name FROM members WHERE member_id = %s", (member_id,))
    return cur.fetchone()


# ---------- categories ----------

def list_categories(cur):
    cur.execute(
        "SELECT c.category_id, c.name, COUNT(b.book_id) AS book_count "
        "FROM categories c LEFT JOIN books b ON b.category_id = c.category_id "
        "GROUP BY c.category_id ORDER BY c.name"
    )
    return cur.fetchall()


def insert_category(cur, name):
    cur.execute("INSERT INTO categories (name) VALUES (%s) RETURNING category_id, name", (name,))
    return cur.fetchone()


def update_category(cur, category_id, name):
    cur.execute("UPDATE categories SET name = %s WHERE category_id = %s "
                "RETURNING category_id, name", (name, category_id))
    return cur.fetchone()


def delete_category(cur, category_id):
    cur.execute("DELETE FROM categories WHERE category_id = %s", (category_id,))
    return cur.rowcount


# ---------- books ----------

BOOK_SELECT = (
    "SELECT b.book_id, b.title, b.author, b.isbn, b.category_id, c.name AS category, "
    "b.total_copies, b.available_copies "
    "FROM books b JOIN categories c ON c.category_id = b.category_id "
)


def search_books(cur, q, category_id):
    escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    like = "%" + escaped + "%"
    cur.execute(
        BOOK_SELECT +
        "WHERE (%(q)s = '' OR b.title ILIKE %(like)s OR b.author ILIKE %(like)s "
        "       OR b.isbn ILIKE %(like)s OR c.name ILIKE %(like)s) "
        "AND (%(cat)s::int IS NULL OR b.category_id = %(cat)s::int) "
        "ORDER BY b.title",
        {"q": q, "like": like, "cat": category_id},
    )
    return cur.fetchall()


def get_book(cur, book_id):
    cur.execute(BOOK_SELECT + "WHERE b.book_id = %s", (book_id,))
    return cur.fetchone()


def lock_book(cur, book_id):
    """Locks the row so two requests for the last copy cannot both succeed."""
    cur.execute("SELECT book_id, title, total_copies, available_copies "
                "FROM books WHERE book_id = %s FOR UPDATE", (book_id,))
    return cur.fetchone()


def insert_book(cur, title, author, isbn, category_id, total):
    cur.execute(
        "INSERT INTO books (title, author, isbn, category_id, total_copies, available_copies) "
        "VALUES (%s, %s, %s, %s, %s, %s) RETURNING book_id",
        (title, author, isbn, category_id, total, total),
    )
    return cur.fetchone()["book_id"]


def update_book(cur, book_id, title, author, isbn, category_id, total, available):
    cur.execute(
        "UPDATE books SET title=%s, author=%s, isbn=%s, category_id=%s, "
        "total_copies=%s, available_copies=%s WHERE book_id=%s",
        (title, author, isbn, category_id, total, available, book_id),
    )
    return cur.rowcount


def delete_book(cur, book_id):
    cur.execute("DELETE FROM books WHERE book_id = %s", (book_id,))
    return cur.rowcount


def change_copies(cur, book_id, delta):
    cur.execute("UPDATE books SET available_copies = available_copies + %s WHERE book_id = %s",
                (delta, book_id))


# ---------- borrowing ----------

BORROW_SELECT = (
    "SELECT br.borrow_id, br.book_id, b.title, b.author, br.member_id, m.full_name AS member_name, "
    "br.librarian_id, br.borrow_date, br.due_date, br.return_date, br.renewal_count, br.status, "
    "(br.status = 'Borrowed' AND br.due_date < CURRENT_DATE) AS is_overdue "
    "FROM borrowing br "
    "JOIN books b ON b.book_id = br.book_id "
    "JOIN members m ON m.member_id = br.member_id "
)


def active_borrow_exists(cur, book_id, member_id):
    cur.execute("SELECT 1 FROM borrowing WHERE book_id = %s AND member_id = %s "
                "AND status IN ('Pending', 'Borrowed')", (book_id, member_id))
    return cur.fetchone() is not None


def insert_borrow(cur, book_id, member_id, librarian_id, status):
    cur.execute(
        "INSERT INTO borrowing (book_id, member_id, librarian_id, borrow_date, due_date, status) "
        "VALUES (%s, %s, %s, CURRENT_DATE, CURRENT_DATE + 14, %s) RETURNING borrow_id",
        (book_id, member_id, librarian_id, status),
    )
    return cur.fetchone()["borrow_id"]


def list_borrowings(cur, member_id=None, status=None):
    sql = BORROW_SELECT + "WHERE (%(m)s::int IS NULL OR br.member_id = %(m)s::int) " \
                          "AND (%(s)s::text IS NULL OR br.status = %(s)s::text) " \
                          "ORDER BY br.borrow_id DESC"
    cur.execute(sql, {"m": member_id, "s": status})
    return cur.fetchall()


def get_borrow(cur, borrow_id):
    cur.execute(BORROW_SELECT + "WHERE br.borrow_id = %s", (borrow_id,))
    return cur.fetchone()


def lock_borrow(cur, borrow_id):
    cur.execute("SELECT borrow_id, book_id, member_id, status, renewal_count FROM borrowing "
                "WHERE borrow_id = %s FOR UPDATE", (borrow_id,))
    return cur.fetchone()


def set_borrow_status(cur, borrow_id, status, librarian_id, set_return_date=False):
    cur.execute(
        "UPDATE borrowing SET status = %s, librarian_id = %s, "
        "return_date = CASE WHEN %s THEN CURRENT_DATE ELSE return_date END "
        "WHERE borrow_id = %s",
        (status, librarian_id, set_return_date, borrow_id),
    )


def renew_borrow(cur, borrow_id):
    cur.execute("UPDATE borrowing SET due_date = due_date + 7, renewal_count = renewal_count + 1 "
                "WHERE borrow_id = %s", (borrow_id,))


# ---------- reservations ----------

RES_SELECT = (
    "SELECT r.reservation_id, r.book_id, b.title, b.author, r.member_id, m.full_name AS member_name, "
    "r.reserved_at, r.status, "
    "CASE WHEN r.status = 'Waiting' THEN ("
    "  SELECT COUNT(*) FROM reservations r2 WHERE r2.book_id = r.book_id AND r2.status = 'Waiting' "
    "  AND (r2.reserved_at, r2.reservation_id) < (r.reserved_at, r.reservation_id)) + 1 END AS position "
    "FROM reservations r "
    "JOIN books b ON b.book_id = r.book_id "
    "JOIN members m ON m.member_id = r.member_id "
)


def insert_reservation(cur, book_id, member_id):
    cur.execute("INSERT INTO reservations (book_id, member_id) VALUES (%s, %s) RETURNING reservation_id",
                (book_id, member_id))
    return cur.fetchone()["reservation_id"]


def waiting_reservation_exists(cur, book_id, member_id):
    cur.execute("SELECT 1 FROM reservations WHERE book_id = %s AND member_id = %s AND status = 'Waiting'",
                (book_id, member_id))
    return cur.fetchone() is not None


def has_waiting(cur, book_id):
    cur.execute("SELECT 1 FROM reservations WHERE book_id = %s AND status = 'Waiting' LIMIT 1", (book_id,))
    return cur.fetchone() is not None


def first_waiting(cur, book_id):
    """The member who has waited longest for this book."""
    cur.execute("SELECT reservation_id, member_id FROM reservations "
                "WHERE book_id = %s AND status = 'Waiting' "
                "ORDER BY reserved_at, reservation_id LIMIT 1 FOR UPDATE", (book_id,))
    return cur.fetchone()


def set_reservation_status(cur, reservation_id, status):
    cur.execute("UPDATE reservations SET status = %s WHERE reservation_id = %s", (status, reservation_id))


def lock_reservation(cur, reservation_id):
    cur.execute("SELECT reservation_id, book_id, member_id, status FROM reservations "
                "WHERE reservation_id = %s FOR UPDATE", (reservation_id,))
    return cur.fetchone()


def get_reservation(cur, reservation_id):
    cur.execute(RES_SELECT + "WHERE r.reservation_id = %s", (reservation_id,))
    return cur.fetchone()


def list_reservations(cur, member_id=None, only_waiting=False):
    cur.execute(RES_SELECT + "WHERE (%(m)s::int IS NULL OR r.member_id = %(m)s::int) "
                "AND (NOT %(w)s OR r.status = 'Waiting') "
                "ORDER BY r.book_id, r.reserved_at, r.reservation_id",
                {"m": member_id, "w": only_waiting})
    return cur.fetchall()


# ---------- dashboard ----------

def dashboard_numbers(cur):
    cur.execute(
        "SELECT (SELECT COUNT(*) FROM books) AS books, "
        "(SELECT COALESCE(SUM(total_copies),0) FROM books) AS total_copies, "
        "(SELECT COALESCE(SUM(available_copies),0) FROM books) AS available_copies, "
        "(SELECT COUNT(*) FROM borrowing WHERE status = 'Borrowed') AS borrowed, "
        "(SELECT COUNT(*) FROM borrowing WHERE status = 'Pending') AS pending, "
        "(SELECT COUNT(*) FROM borrowing WHERE status = 'Borrowed' AND due_date < CURRENT_DATE) AS overdue, "
        "(SELECT COUNT(*) FROM reservations WHERE status = 'Waiting') AS waiting, "
        "(SELECT COUNT(*) FROM members) AS members"
    )
    return cur.fetchone()
