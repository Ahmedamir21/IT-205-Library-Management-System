-- Library Management System - database schema (PostgreSQL)
-- Same tables and names as the Phase 1 ERD.

DROP TABLE IF EXISTS reservations CASCADE;
DROP TABLE IF EXISTS borrowing CASCADE;
DROP TABLE IF EXISTS books CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS members CASCADE;
DROP TABLE IF EXISTS librarians CASCADE;

CREATE TABLE categories (
    category_id SERIAL PRIMARY KEY,
    name        VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE books (
    book_id          SERIAL PRIMARY KEY,
    title            VARCHAR(150) NOT NULL,
    author           VARCHAR(100) NOT NULL,
    isbn             VARCHAR(20)  NOT NULL UNIQUE,
    category_id      INT NOT NULL REFERENCES categories(category_id) ON DELETE RESTRICT,
    total_copies     INT NOT NULL CHECK (total_copies >= 0),
    available_copies INT NOT NULL,
    -- available copies can never be negative or more than the total
    CONSTRAINT chk_available CHECK (available_copies >= 0 AND available_copies <= total_copies)
);

CREATE TABLE members (
    member_id     SERIAL PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    email         VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    phone         VARCHAR(20),
    join_date     DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE librarians (
    librarian_id  SERIAL PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    email         VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL
);

CREATE TABLE borrowing (
    borrow_id     SERIAL PRIMARY KEY,
    book_id       INT NOT NULL REFERENCES books(book_id)       ON DELETE RESTRICT,
    member_id     INT NOT NULL REFERENCES members(member_id)   ON DELETE RESTRICT,
    librarian_id  INT REFERENCES librarians(librarian_id)      ON DELETE RESTRICT,
    borrow_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date      DATE NOT NULL,
    return_date   DATE,
    renewal_count INT NOT NULL DEFAULT 0 CHECK (renewal_count IN (0, 1)),
    status        VARCHAR(10) NOT NULL DEFAULT 'Pending'
                  CHECK (status IN ('Pending', 'Borrowed', 'Returned', 'Rejected')),
    CONSTRAINT chk_return_date CHECK (return_date IS NULL OR return_date >= borrow_date)
);

-- a member cannot hold the same book twice at the same time
CREATE UNIQUE INDEX uq_active_borrow
    ON borrowing (book_id, member_id)
    WHERE status IN ('Pending', 'Borrowed');

CREATE TABLE reservations (
    reservation_id SERIAL PRIMARY KEY,
    book_id        INT NOT NULL REFERENCES books(book_id)     ON DELETE RESTRICT,
    member_id      INT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
    reserved_at    TIMESTAMP NOT NULL DEFAULT NOW(),
    status         VARCHAR(10) NOT NULL DEFAULT 'Waiting'
                   CHECK (status IN ('Waiting', 'Fulfilled', 'Cancelled'))
);

-- a member can wait only once for the same book
CREATE UNIQUE INDEX uq_waiting_reservation
    ON reservations (book_id, member_id)
    WHERE status = 'Waiting';

CREATE INDEX idx_books_category   ON books(category_id);
CREATE INDEX idx_borrowing_member ON borrowing(member_id);
CREATE INDEX idx_borrowing_book   ON borrowing(book_id);
