# Library Management System

IT 205 Enterprise Systems Architecture, Team 2, Phase 2 (client-server implementation).

Team: Fadya Ebrahem Saad (202505939), Ahmed Zeyada (202507440, team leader), Zeyad Fouad (202505153), Fatma Reda Elbaz (202402632).

This is a small client-server web app for a library. The browser (HTML, CSS, JavaScript) sends requests to a Flask server, and the server reads and writes a PostgreSQL database. The design follows our Phase 1 report (same six tables, same Borrow Book workflow).

## What is implemented

- Login for two roles (member and librarian) and member registration
- Reading hall page: sections (categories) on a floor plan, click a section to open its shelf, click a book to see its copies and borrow it
- Search by title, author, ISBN or category
- Borrow workflow: member requests a book (Pending), librarian approves or rejects it, librarian records the return
- Librarian can also record a borrow directly for a member at the desk
- Librarian can add, edit and delete books and categories
- Librarian dashboard (books, copies, borrowed, pending, overdue, members)
- Member page with the borrowing history, due dates and a Renew button
- Renewal: a borrowed book can be renewed once for 7 more days, unless another member is waiting for it
- Reservations: a member can join the queue for a book with no free copies, and a returned copy goes to the first member in the queue

## Prerequisites

- Python 3.10 or newer
- PostgreSQL 14 or newer, running on localhost port 5432
- A browser

## Setup

1. Get the code and open a terminal in the project folder.

2. Create a virtual environment and install the packages.

   Windows:
   ```
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```
   Linux / Mac:
   ```
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```

3. Tell the app how to reach PostgreSQL. Use your own postgres password.

   Windows (PowerShell):
   ```
   $env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/library"
   ```
   Linux / Mac:
   ```
   export DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/library"
   ```
   If you skip this, the app uses `postgres:postgres@localhost:5432/library`.

4. Create the database, the tables and the sample data:
   ```
   python database/setup_db.py
   ```
   This creates a database called `library` if it does not exist, runs `database/schema.sql` and then `database/seed.sql`.

   **Warning: this script deletes all existing data.** `schema.sql` drops and recreates every table, so running it again resets the database to the sample data. Never run it against a database that holds real records. It is meant for setting up and for resetting before a demo.

   If you prefer psql, create the database yourself and run the two files in this order:
   ```
   psql -U postgres -c "CREATE DATABASE library"
   psql -U postgres -d library -f database/schema.sql
   psql -U postgres -d library -f database/seed.sql
   ```

## Run

```
python run.py
```

Open http://localhost:5000 in the browser. Keep the terminal open while using the app.

Optional environment variables:

| Variable | Default | What it does |
|----------|---------|--------------|
| `SECRET_KEY` | random key made at start | Signs the login cookie. If it is not set, everyone is logged out each time the server restarts. Set it to any long random text to keep logins. |
| `FLASK_DEBUG` | off | Set to `1` for the debugger and auto reload while developing. Never use it on a shared machine. |
| `PORT` | 5000 | Port the server listens on. |
| `HOST` | 127.0.0.1 | Address the server listens on. |

## Sample accounts (fictional)

| Role      | Email                 | Password     |
|-----------|-----------------------|--------------|
| Librarian | librarian@example.com | librarian123 |
| Member    | mona@example.com      | member123    |
| Member    | omar@example.com      | member123    |
| Member    | laila@example.com     | member123    |

## How to use it

As a member:
1. Log in (or register a new member account).
2. In the hall, click a section, then click a book on the shelf. The bar at the bottom shows how many copies are free.
3. Press "Request to borrow". The request is saved as Pending and one copy is taken from the available copies.
4. Open "My books" to see the status and due date.
5. You can also type in the search box to look for a book by title, author, ISBN or category.
6. If a book has no free copies, the button changes to "Reserve this book". Your queue position shows under "My reservations" and you can leave the queue there.
7. On a borrowed book, "Renew +7 days" works once.

As a librarian:
1. Log in with the librarian account, you land on the Librarian panel.
2. Requests tab: approve a request when the member comes to collect the book, or reject it (the copy goes back).
3. On loan tab: press "Record return" when the book comes back.
4. Books and Categories tabs: add, edit and delete records.
5. Members tab: record a borrow directly for a member at the desk.
6. Reservations tab: who is waiting for which book, in queue order. When you record a return or reject a request and someone is waiting, the copy becomes a Pending request for the first member in the queue.
7. Overview tab: the dashboard numbers and the overdue list.

## Rules and errors the server handles

| Case | Response |
|------|----------|
| Book has no copies left | 409 "Book not available" |
| Member already has the same book (Pending or Borrowed) | 409 |
| Wrong email or password | 401 |
| Not logged in / wrong role | 401 / 403 |
| Missing or invalid input (empty fields, bad email, bad ISBN, short password) | 400 with the field name |
| Duplicate email or ISBN | 409 |
| Deleting a book or category that is still used | 409 |
| Approving, rejecting or returning a record in the wrong state | 409 |
| Renewing a book twice, an overdue book, a book that is not borrowed, or a book someone is waiting for | 409 |
| Reserving a book that has free copies, a book you already hold, or one you already wait for | 409 |
| Renewing or cancelling another member's record | 404 |
| Database is down | 503 with a short message |

Borrowing inserts the borrowing row and lowers `available_copies` in one transaction, and the book row is locked while it happens, so two members cannot take the last copy together. The database also has its own checks (available copies between 0 and total, one active borrow per member and book).

## Project structure

```
app/
  __init__.py       Flask app and routes (/api/...)
  services.py       validation and business rules
  data_access.py    all SQL queries
  db.py             database connection
database/
  schema.sql        the six tables
  seed.sql          sample data
  setup_db.py       creates the database and loads both files
templates/          HTML pages
static/             CSS and JavaScript
docs/               report with screenshots
run.py              starts the server
```

## Main API routes

| Method | Route | Who | What it does |
|--------|-------|-----|--------------|
| POST | /api/login, /api/register, /api/logout | all | account |
| GET | /api/books?q=&category_id= | logged in | search books |
| POST, PUT, DELETE | /api/books | librarian | manage books |
| GET, POST, PUT, DELETE | /api/categories | logged in / librarian | categories |
| POST | /api/borrow | member | request a book |
| POST | /api/borrow/direct | librarian | record a borrow for a member |
| GET | /api/borrowings | logged in | member sees own, librarian sees all |
| POST | /api/borrowings/<id>/approve, reject, return | librarian | change status |
| POST | /api/borrowings/<id>/renew | member | renew once for 7 days |
| POST | /api/reserve | member | join the queue for a book |
| GET | /api/reservations | logged in | member sees own, librarian sees the waiting queue |
| POST | /api/reservations/<id>/cancel | member | leave the queue |
| GET | /api/dashboard, /api/members | librarian | numbers and member list |

## Team split (Phase 2)

Everyone studies their own part and explains it to the TA.

| Member | Part | Files | What to be ready to explain |
|--------|------|-------|-----------------------------|
| Fadya | Client (the interface) | `templates/`, `static/` | Login, hall, My books and librarian pages. How a page sends a request to the server with `fetch` on `/api/...`. How success and error messages are shown. |
| Ahmed (Team Leader) | Database | `database/`, `app/db.py`, `app/data_access.py` | The six tables and their constraints. How the server connects to PostgreSQL (port 5432). Commit and rollback. Ahmed also uploads the submission. |
| Zeyad | Server and rules | `app/__init__.py`, `app/services.py` | Validation, roles and status codes (201, 409, 503 and so on). The Borrow Book flow step by step. How a transaction and a row lock stop two members from taking the last copy. |
| Fatma | Running, demo and documentation | `README.md`, `docs/`, the report, the ZIP | Testing the setup from scratch before submission. Running the demo in the discussion. Explaining deployment and what changed from Phase 1. |

### Demo order (about 3 minutes)

1. Fatma starts the application.
2. Fadya requests a book as a member.
3. Zeyad explains how the request reached the server.
4. Ahmed shows the new row in the database.
5. Zeyad or Fatma triggers the "Book not available" error.

### Before the discussion

- Everyone reads `docs/discussion_notes.md`, which has the questions the TA is likely to ask.
- Everyone knows the big picture: Client, then Server, then Database.
- We agree whose laptop runs the demo.

## Known limitations

- The due date is counted from the day the member sends the request (14 days), as FR-05 describes, not from the day the librarian approves it. A request that waits for approval therefore leaves fewer days.
- A member cannot cancel a Pending request. The librarian rejects it instead, which gives the copy back. Members can cancel their own Waiting reservations.
- A member cannot renew an overdue book. They return it first.
- There are no automated tests yet. They belong to Phase 3. The checks so far were made by running the API and the interface by hand.
- The server is the Flask development server. It is fine for the lab and the demo, not for production.
- The database is created by `setup_db.py` and not by migrations. For this project the schema is small and fixed, and a reset is acceptable. A real system would use migrations.

## Security notes

- Passwords are hashed with Werkzeug and never stored or returned as plain text.
- All SQL uses parameters, so input is never placed into the query text. The search escapes `%`, `_` and `\` so they are matched as normal characters.
- The session cookie is HttpOnly and SameSite=Lax. Every state-changing route is a POST that reads JSON, and browsers do not send a cross-site JSON POST with the cookie, so there is no CSRF token. If the app ever accepts form posts, a token should be added.
