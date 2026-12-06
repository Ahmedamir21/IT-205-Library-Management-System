# Discussion notes (Phase 2)

Short notes so every team member can explain the system to the TA.

## The 30 second explanation

The browser shows the pages and sends requests as JSON to the Flask server. Flask checks who is logged in, the service layer validates the input and applies the borrowing rules, and the data access layer sends SQL to PostgreSQL. The answer goes back as JSON with a status code, and the browser shows the message. It is the same three tiers as the Phase 1 architecture diagram.

## Where each tier lives in the code

| Tier | Files | What it does |
|------|-------|--------------|
| Client | `templates/`, `static/js/`, `static/css/` | pages, forms, calls the API with fetch, shows success and error messages |
| Application server | `app/__init__.py` (routes), `app/services.py` (rules) | login check, role check, validation, borrowing rules |
| Data access | `app/data_access.py`, `app/db.py` | only SQL, one connection per request |
| Database | `database/schema.sql` | six tables, keys and CHECK constraints |

## Borrow Book step by step (the workflow we demonstrate)

1. Member clicks Request to borrow, `static/js/hall.js` sends `POST /api/borrow` with `{book_id}`.
2. Route `api_borrow` checks the session (401 if not logged in, 403 if not a member).
3. `services.request_borrow` opens one transaction:
   - locks the book row with `SELECT ... FOR UPDATE`
   - `available_copies = 0` gives 409 "Book not available"
   - member already has this book gives 409
   - otherwise inserts a Pending row (due date = today + 14) and lowers `available_copies` by 1
4. Commit if everything worked, rollback if anything failed (`app/db.py`).
5. The server returns 201 with the new record, the page shows the message and reloads the shelf.

## Questions the TA may ask

**How does the client talk to the server?**
HTTP requests to `/api/...` with JSON bodies, using `fetch`. The server answers with JSON and a status code (200, 201, 400, 401, 403, 404, 409, 503).

**How does the server talk to the database?**
With psycopg2 over TCP port 5432. Every request opens a connection, runs its SQL and commits or rolls back.

**What if two members request the last copy at the same time?**
The book row is locked while the first request runs, so the second one waits and then sees 0 copies and gets 409. As a second protection the database has `CHECK (available_copies >= 0)` and a unique index on (book, member) for Pending and Borrowed rows.

**Why do the borrowing row and the copy count change in one transaction?**
So we never get a borrowing record without the copy being taken, or the opposite. If one statement fails, both are rolled back.

**Where is validation done?**
In `services.py` before any data changes (empty fields, email format, ISBN format, password length, numbers). The database constraints are the second layer.

**How are passwords stored?**
Hashed with Werkzeug (`generate_password_hash`), never in plain text. Wrong email and wrong password give the same message.

**What errors do you handle?**
No copies left, duplicate borrow, wrong login, missing input, duplicate email or ISBN, deleting a book that has borrowing records, wrong status order (return a book that is not borrowed), database down (503). The client also has a 10 second timeout and shows a clear message if the server cannot be reached.

**What changed from Phase 1?**
Nothing in the tables or the workflow. Renewal and reservation queue are not implemented yet, the reservations table exists but is not used by the screens.

## Demo order (about 3 minutes)

1. Start PostgreSQL and run `python database/setup_db.py`, then `python run.py`.
2. Log in as `omar@example.com`, open Computer Science, pick Operating System Concepts, request it (success).
3. Show the row in the database: `SELECT * FROM borrowing ORDER BY borrow_id DESC LIMIT 2;`
4. Log in as `laila@example.com` in another window and request the same book (409 Book not available).
5. Log in as `librarian@example.com`, approve Omar's request, then record the return.
