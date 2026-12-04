import sqlite3
from flask import current_app, g

USERS = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    display_name TEXT,
    session_version INTEGER NOT NULL DEFAULT 0
);
"""

RUNS = """
CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    started_at REAL NOT NULL,
    completed_at REAL,
    score INTEGER CHECK(score BETWEEN 0 AND 3000),
    mode TEXT NOT NULL DEFAULT 'legacy20',
    traffic TEXT,
    CHECK ((completed_at IS NULL AND score IS NULL) OR
           (completed_at IS NOT NULL AND score IS NOT NULL))
);
"""


def get_db():
    if 'db' not in g:
        g.db = sqlite3.connect(current_app.config['DATABASE'], timeout=10)
        g.db.row_factory = sqlite3.Row
        g.db.execute('PRAGMA foreign_keys = ON')
    return g.db


def close_db(error=None):
    db = g.pop('db', None)
    if db is not None:
        db.close()


def init_db():
    db = get_db()
    # Serialize the column check and changes if multiple processes start together.
    with db:
        db.execute('BEGIN IMMEDIATE')
        db.execute(USERS)
        db.execute(RUNS)
        run_columns = {column['name'] for column in db.execute('PRAGMA table_info(runs)')}
        if 'mode' not in run_columns:
            db.execute('ALTER TABLE runs RENAME TO runs_before_review4')
            db.execute(RUNS)
            db.execute('''INSERT INTO runs(id, user_id, started_at, completed_at, score)
                          SELECT id, user_id, started_at, completed_at, score FROM runs_before_review4''')
            db.execute('DROP TABLE runs_before_review4')
        db.execute('''CREATE UNIQUE INDEX IF NOT EXISTS one_pending_run ON runs(user_id)
                      WHERE completed_at IS NULL''')
        columns = {column['name'] for column in db.execute('PRAGMA table_info(users)')}
        if 'display_name' not in columns:
            db.execute('ALTER TABLE users ADD COLUMN display_name TEXT')
        if 'session_version' not in columns:
            db.execute('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0')
