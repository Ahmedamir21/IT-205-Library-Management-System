"""Creates the database (if needed), the tables and the sample data.

Usage:  python database/setup_db.py
It reads DATABASE_URL from the environment, same as the app.
"""
import os
import sys
from urllib.parse import urlparse

import psycopg2
from psycopg2 import sql

DEFAULT_URL = "postgresql://postgres:postgres@localhost:5432/library"
URL = os.environ.get("DATABASE_URL", DEFAULT_URL)
HERE = os.path.dirname(os.path.abspath(__file__))


def create_database_if_missing():
    parsed = urlparse(URL)
    db_name = parsed.path.lstrip("/")
    admin_url = parsed._replace(path="/postgres").geturl()
    conn = psycopg2.connect(admin_url)
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (db_name,))
    if cur.fetchone() is None:
        cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(db_name)))
        print("created database", db_name)
    conn.close()


def run_file(cur, name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        cur.execute(f.read())
    print("ran", name)


def main():
    try:
        create_database_if_missing()
        conn = psycopg2.connect(URL)
        cur = conn.cursor()
        run_file(cur, "schema.sql")
        run_file(cur, "seed.sql")
        conn.commit()
        conn.close()
    except psycopg2.OperationalError as e:
        print("Could not connect to PostgreSQL:", str(e).strip())
        print("Check that PostgreSQL is running and DATABASE_URL is correct.")
        sys.exit(1)
    print("Database is ready.")


if __name__ == "__main__":
    main()
