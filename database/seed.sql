-- Sample data for testing (fictional accounts only)
-- Librarian login: librarian@example.com / librarian123
-- Member logins:   mona@example.com, omar@example.com, laila@example.com / member123

INSERT INTO categories (name) VALUES
    ('Computer Science'),
    ('Engineering'),
    ('Science'),
    ('Fiction'),
    ('History'),
    ('Self Development');

INSERT INTO books (title, author, isbn, category_id, total_copies, available_copies) VALUES
    ('Clean Code',                         'Robert C. Martin',   '9780132350884', 1, 3, 3),
    ('Introduction to Algorithms',         'Thomas H. Cormen',   '9780262046305', 1, 2, 2),
    ('Database System Concepts',           'Abraham Silberschatz','9780078022159', 1, 4, 4),
    ('Computer Networking',                'James Kurose',       '9780136681557', 1, 2, 2),
    ('Operating System Concepts',          'Abraham Silberschatz','9781119800361', 1, 1, 1),
    ('Fundamentals of Electric Circuits',  'Charles Alexander',  '9781260570793', 2, 3, 3),
    ('Digital Design',                     'M. Morris Mano',     '9780134549897', 2, 2, 2),
    ('Engineering Mechanics',              'Russell C. Hibbeler','9780134814971', 2, 2, 2),
    ('Signals and Systems',                'Alan V. Oppenheim',  '9780138147570', 2, 1, 1),
    ('A Brief History of Time',            'Stephen Hawking',    '9780553380163', 3, 3, 3),
    ('Cosmos',                             'Carl Sagan',         '9780345539434', 3, 2, 2),
    ('The Selfish Gene',                   'Richard Dawkins',    '9780198788607', 3, 2, 2),
    ('Physics for Scientists and Engineers','Raymond Serway',    '9781337553292', 3, 3, 3),
    ('The Great Gatsby',                   'F. Scott Fitzgerald','9780743273565', 4, 3, 3),
    ('1984',                               'George Orwell',      '9780451524935', 4, 4, 4),
    ('The Alchemist',                      'Paulo Coelho',       '9780062315007', 4, 2, 2),
    ('Pride and Prejudice',                'Jane Austen',        '9780141439518', 4, 2, 2),
    ('Sapiens',                            'Yuval Noah Harari',  '9780062316110', 5, 3, 3),
    ('Guns, Germs, and Steel',             'Jared Diamond',      '9780393354324', 5, 2, 2),
    ('The Histories',                      'Herodotus',          '9780140449082', 5, 1, 1),
    ('Atomic Habits',                      'James Clear',        '9780735211292', 6, 4, 4),
    ('Deep Work',                          'Cal Newport',        '9781455586691', 6, 2, 2),
    ('The 7 Habits of Highly Effective People','Stephen R. Covey','9781982137274', 6, 2, 2),
    ('Mindset',                            'Carol S. Dweck',     '9780345472328', 6, 2, 2);

INSERT INTO librarians (full_name, email, password_hash) VALUES
    ('Sara Hassan', 'librarian@example.com',
     'scrypt:32768:8:1$ucai27tjbrbxidGC$bf92e72922f86335ea839ca57adcd1afcc5d5ac118a7d9a4b5e0007a02bac1492ef642671b94e2b694613699f9e47357a8accce695045e498623d9fb0b055a7c');

INSERT INTO members (full_name, email, password_hash, phone) VALUES
    ('Mona Adel',  'mona@example.com',  'scrypt:32768:8:1$eSwdzzCchijYFeoO$93a169cbf19984e3bb335fb99d6439a2ca152ba28733433015c0e95908c7095de12763fb120a14fb32ac5ded1c29b097e8baa611707ebb8edcf6cb032e375341', '01000000001'),
    ('Omar Samy',  'omar@example.com',  'scrypt:32768:8:1$eSwdzzCchijYFeoO$93a169cbf19984e3bb335fb99d6439a2ca152ba28733433015c0e95908c7095de12763fb120a14fb32ac5ded1c29b097e8baa611707ebb8edcf6cb032e375341', '01000000002'),
    ('Laila Nabil','laila@example.com', 'scrypt:32768:8:1$eSwdzzCchijYFeoO$93a169cbf19984e3bb335fb99d6439a2ca152ba28733433015c0e95908c7095de12763fb120a14fb32ac5ded1c29b097e8baa611707ebb8edcf6cb032e375341', '01000000003');

-- a few borrowing records so the screens are not empty
INSERT INTO borrowing (book_id, member_id, librarian_id, borrow_date, due_date, return_date, status) VALUES
    (1,  1, 1, CURRENT_DATE - 20, CURRENT_DATE - 6,  NULL,             'Borrowed'),  -- overdue
    (15, 2, 1, CURRENT_DATE - 5,  CURRENT_DATE + 9,  NULL,             'Borrowed'),
    (10, 3, 1, CURRENT_DATE - 30, CURRENT_DATE - 16, CURRENT_DATE - 18,'Returned'),
    (21, 1, NULL, CURRENT_DATE,   CURRENT_DATE + 14, NULL,             'Pending');

-- keep available_copies consistent with the records above
UPDATE books b
SET available_copies = b.total_copies - (
    SELECT COUNT(*) FROM borrowing br
    WHERE br.book_id = b.book_id AND br.status IN ('Pending', 'Borrowed')
);
