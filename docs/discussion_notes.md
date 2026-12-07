# Discussion notes (Phase 2)

Short notes so every team member can explain the system to the TA.

## The 30 second explanation

The browser shows the pages and sends requests as JSON to the Flask server. Flask checks who is logged in. The service layer validates the input and applies the borrowing rules, and the data access layer sends SQL to PostgreSQL. The answer goes back as JSON with a status code, and the browser shows the message. These are the same three tiers as the Phase 1 architecture diagram.

## Where each tier lives in the code

| Tier | Files | What it does |
|------|-------|--------------|
| Client | `templates/`, `static/js/`, `static/css/` | pages and forms, calls the API with fetch, shows success and error messages |
| Application server | `app/__init__.py` (routes), `app/services.py` (rules) | login check, role check, validation, borrowing rules |
| Data access | `app/data_access.py`, `app/db.py` | only SQL, one connection per request |
| Database | `database/schema.sql` | six tables, keys and CHECK constraints |

## Borrow Book step by step

1. The member clicks Request to borrow. `static/js/hall.js` sends `POST /api/borrow` with `{book_id}`.
2. The route `api_borrow` checks the session (401 if not logged in, 403 if not a member).
3. `services.request_borrow` opens one transaction. It locks the book row with `SELECT ... FOR UPDATE`. With no copies left it answers 409 "Book not available", and the same happens if the member already has this book. Otherwise it inserts a Pending row (due date today + 14) and lowers `available_copies` by 1.
4. The transaction commits if everything worked and rolls back if anything failed (`app/db.py`).
5. The server returns 201 with the new record. The page shows the message and reloads the shelf.

## Renewal and reservations

Renewal (`services.renew`): the member must own the record and the status must be Borrowed. The server refuses if `renewal_count` is already 1, if the book is overdue, or if anyone is waiting for the book. Otherwise it adds 7 days to `due_date` and sets `renewal_count` to 1.

Reservation (`services.reserve`): allowed only when the book has no free copies, the member does not hold it, and the member is not already waiting for it. The row goes into `reservations` with status Waiting. The queue position is the number of Waiting rows for that book with an earlier `reserved_at`, plus one.

Offering a copy (`services._offer_copies`): it runs after a return, after a rejected request, and after the librarian raises the number of copies. While the book has a free copy and someone is waiting, the oldest reservation becomes Fulfilled, a Pending borrow row is created for that member and `available_copies` goes down by one. The copy stays taken until the librarian approves the request, so nobody can skip the queue.

The only database change from Phase 1 is a unique index on `reservations (book_id, member_id)` for Waiting rows, so a member cannot join the same queue twice.

## Questions the TA may ask

### How does the client talk to the server?
With HTTP requests to `/api/...` that carry JSON, sent by `fetch`. The server answers with JSON and a status code (200, 201, 400, 401, 403, 404, 409, 503).

### How does the server talk to the database?
With psycopg2 over TCP port 5432. Every request opens a connection, runs its SQL and commits or rolls back.

### What if two members request the last copy at the same time?
The book row is locked while the first request runs. The second one waits, then sees 0 copies and gets 409. The database adds two more checks: `CHECK (available_copies >= 0)` and a unique index on (book, member) for Pending and Borrowed rows.

### Why do the borrowing row and the copy count change in one transaction?
Otherwise a borrowing record could exist without the copy being taken, or the other way round. If one statement fails, both are rolled back.

### Where is validation done?
In `services.py`, before any data changes: empty fields, email format, ISBN format, password length and numbers. The database constraints are the second layer.

### How are passwords stored?
Hashed with Werkzeug (`generate_password_hash`). Wrong email and wrong password give the same message.

### Which errors do you handle?
No copies left, duplicate borrow, wrong login, missing input, duplicate email or ISBN, deleting a book that has borrowing records, actions on a record in the wrong state (returning a book that is not borrowed, renewing twice, reserving a book that has free copies), and a database that is down (503). The client also times out after 10 seconds and shows a clear message if the server cannot be reached.

### What changed from Phase 1?
The tables and the Borrow Book workflow are the same. Renewal and the reservation queue (FR-09 and FR-10) are now implemented, and the unique index above is new.

### Why can an overdue book not be renewed?
Renewing would hide the delay and give a late book seven more days. The member has to return it first, and then can borrow it again if no one is waiting. The check is in `services.renew` and the Renew button is hidden for overdue records.

### The due date counts from the request, not from approval. Why?
FR-05 in Phase 1 says the due date is the request date plus 14 days, so we kept it. The downside is that a slow approval shortens the loan. Moving it to the approval step is a small change in `approve` if the TA prefers it.

### Can a member cancel a Pending request?
No, the librarian rejects it. This is a known limitation and it is written in the README. Phase 1 only gave the cancel action to reservations.

### Why is there no CSRF token?
The cookie is SameSite=Lax and every change goes through a POST with a JSON body. A cross-site page cannot send that with the cookie. We list it in the README as a decision, with the condition that would change it.

### Why no migrations, Docker or connection pool?
The schema is small and fixed for this phase, so `setup_db.py` is enough, and it says clearly that it wipes the data. One connection per request is fine for a few users. These would come with a real deployment, not Phase 2.

### Why are there no automated tests?
They belong to Phase 3. For Phase 2 we ran the API and the interface by hand, including the error cases in the screenshots PDF.

## Team split (Phase 2)

Everyone studies their own part and explains it to the TA.

| Member | Part | Files | What to be ready to explain |
|--------|------|-------|-----------------------------|
| Fadya | Client (the interface) | `templates/`, `static/` | Login, hall, My books and librarian pages. How a page sends a request to the server with `fetch` on `/api/...`. How success and error messages are shown. |
| Ahmed (Team Leader) | Database | `database/`, `app/db.py`, `app/data_access.py` | The six tables and their constraints. How the server connects to PostgreSQL (port 5432). Commit and rollback. Ahmed also uploads the submission. |
| Zeyad | Server and rules | `app/__init__.py`, `app/services.py` | Validation, roles and status codes (201, 409, 503 and so on). The Borrow Book flow step by step. How a transaction and a row lock stop two members from taking the last copy. |
| Fatma | Running, demo and documentation | `README.md`, `docs/`, the report, the ZIP | Testing the setup from scratch before submission. Running the demo in the discussion. Explaining deployment and what changed from Phase 1. |

### Team demo order (about 3 minutes)

1. Fatma starts the application.
2. Fadya requests a book as a member.
3. Zeyad explains how the request reached the server.
4. Ahmed shows the new row in the database.
5. Zeyad or Fatma triggers the "Book not available" error.

### Before the discussion

- Everyone reads `docs/discussion_notes.md`, which has the questions the TA is likely to ask.
- Everyone knows the big picture: Client, then Server, then Database.
- We agree whose laptop runs the demo.

## Full demo script (about 4 minutes)

1. Start PostgreSQL, run `python database/setup_db.py`, then `python run.py`.
2. Log in as `omar@example.com`, open Computer Science, pick Operating System Concepts and request it (success).
3. Show the row in the database: `SELECT * FROM borrowing ORDER BY borrow_id DESC LIMIT 2;`
4. Log in as `laila@example.com` in another window. The book has 0 copies, so press Reserve (queue position 1).
5. Log in as `librarian@example.com`, approve Omar's request, then record the return. Laila now has a Pending request for the book, and her reservation shows Fulfilled in the database.
6. As Omar, open My books and renew 1984. A second try shows the "already renewed once" message.
