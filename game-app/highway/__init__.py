import json
import os
import math
import secrets
import sqlite3
import time
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

from flask import Flask, abort, flash, jsonify, redirect, render_template, request, session, url_for, send_from_directory
from flask_login import LoginManager, UserMixin, current_user, login_required, login_user, logout_user
from flask_wtf import FlaskForm, CSRFProtect
from flask_wtf.csrf import CSRFError, generate_csrf
from werkzeug.security import check_password_hash, generate_password_hash
from wtforms import PasswordField, StringField
from wtforms.validators import InputRequired, Length, Regexp

from .db import close_db, get_db, init_db


CATALOG = json.loads(Path(__file__).with_name('rules.json').read_text())
MODE_RULES = {
    'legacy20': {'duration_seconds': 20, 'max_speed': 40},
    'timed60': CATALOG['timed60'],
    'timed60-v2': CATALOG['timed60'],
}


class Credentials(FlaskForm):
    username = StringField('Username', filters=[lambda s: s.strip() if s else s],
                           validators=[Length(min=3, max=32), Regexp(r'^[A-Za-z0-9_]+$')])
    password = PasswordField('Password', validators=[Length(min=12, max=128)])


class DisplayNameForm(FlaskForm):
    display_name = StringField('Display name', filters=[lambda s: s.strip() if s else s],
                               validators=[InputRequired(), Length(min=1, max=40)])


class ChangePasswordForm(FlaskForm):
    current_password = PasswordField('Current password', validators=[Length(min=12, max=128)])
    new_password = PasswordField('New password', validators=[Length(min=12, max=128)])


class User(UserMixin):
    def __init__(self, row):
        self.id = row['id']
        self.username = row['username']
        self.display_name = row['display_name'] or self.username
        self.session_version = row['session_version']


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_mapping(
        DATABASE=str(Path(app.instance_path) / 'highway.sqlite3'),
        SECRET_KEY=os.environ.get('HIGHWAY_SECRET_KEY'),
        SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax',
        SESSION_COOKIE_SECURE=os.environ.get('HIGHWAY_HTTPS') == '1',
        PERMANENT_SESSION_LIFETIME=timedelta(hours=2),
        MAX_CONTENT_LENGTH=16 * 1024,
    )
    if test_config:
        app.config.update(test_config)
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    if not app.config['SECRET_KEY']:
        # A local secret persists across restarts, never enters Git, and is owner-only.
        secret_path = Path(app.instance_path) / 'secret.key'
        try:
            fd = os.open(secret_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            pass
        else:
            with os.fdopen(fd, 'w') as handle:
                handle.write(secrets.token_hex(32))
        app.config['SECRET_KEY'] = secret_path.read_text().strip()
        if len(app.config['SECRET_KEY']) < 32:
            raise RuntimeError('Local secret file is invalid; supply HIGHWAY_SECRET_KEY.')
    CSRFProtect(app)
    login = LoginManager(app)
    app.teardown_appcontext(close_db)

    @login.user_loader
    def load_user(user_id):
        row = get_db().execute('SELECT * FROM users WHERE id = ?', (user_id,)).fetchone()
        if row is None or session.get('session_version') != row['session_version']:
            session.clear()
            return None
        return User(row)

    @login.unauthorized_handler
    def unauthorized():
        if request.path.startswith('/api/'):
            return jsonify(error='Authentication required'), 401
        return redirect(url_for('login_view'))

    @app.errorhandler(CSRFError)
    def csrf_error(error):
        if request.path.startswith('/api/'):
            return jsonify(error='Invalid or missing CSRF token'), 400
        return render_template('error.html', message='Form expired or CSRF token missing. Reload and try again.'), 400

    @app.after_request
    def security_headers(response):
        response.headers['Cache-Control'] = 'no-store'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Content-Security-Policy'] = "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'"
        return response

    @app.get('/')
    def index():
        best_score = None
        if current_user.is_authenticated:
            best_score = get_db().execute(
                'SELECT MAX(score) FROM runs WHERE user_id = ? AND completed_at IS NOT NULL',
                (current_user.id,),
            ).fetchone()[0]
        return render_template('index.html', best_score=best_score)

    frontend = Path(app.config.get('FRONTEND_DIST', Path(app.root_path).parent / 'frontend' / 'dist'))

    @app.get('/play/')
    @login_required
    def play():
        if not (frontend / 'index.html').is_file():
            return render_template('error.html', message='Build the game first: cd game-app/frontend && npm ci && npm run build'), 503
        return send_from_directory(frontend, 'index.html')

    @app.get('/play/assets/<path:filename>')
    @login_required
    def game_asset(filename):
        return send_from_directory(frontend / 'assets', filename)

    @app.route('/register', methods=['GET', 'POST'])
    def register():
        form = Credentials()
        error = None
        if form.validate_on_submit():
            db = get_db()
            try:
                db.execute('INSERT INTO users(username, password_hash) VALUES (?, ?)',
                           (form.username.data.lower(), generate_password_hash(form.password.data)))
                db.commit()
            except sqlite3.IntegrityError:
                db.rollback()
                error = 'Username is already registered.'
            else:
                return redirect(url_for('login_view'))
        status = 400 if request.method == 'POST' else 200
        return render_template('auth.html', form=form, title='Register', error=error), status

    @app.route('/login', methods=['GET', 'POST'])
    def login_view():
        form = Credentials()
        error = None
        if form.validate_on_submit():
            row = get_db().execute('SELECT * FROM users WHERE username = ?', (form.username.data,)).fetchone()
            if row and check_password_hash(row['password_hash'], form.password.data):
                session.clear()
                login_user(User(row), remember=False)
                session['session_version'] = row['session_version']
                session.permanent = True
                return redirect(url_for('dashboard'))
            error = 'Invalid username or password.'
        return render_template('auth.html', form=form, title='Sign in', error=error), (400 if request.method == 'POST' else 200)

    @app.post('/logout')
    @login_required
    def logout():
        logout_user()
        session.clear()
        return redirect(url_for('index'))

    @app.get('/dashboard')
    @login_required
    def dashboard():
        runs = get_db().execute(
            """SELECT id, score, mode, traffic, datetime(completed_at, 'unixepoch') AS saved_at
               FROM runs WHERE user_id = ? AND completed_at IS NOT NULL
               ORDER BY completed_at DESC, id DESC""",
            (current_user.id,),
        ).fetchall()
        return render_template(
            'dashboard.html',
            total_runs=len(runs),
            best_score=max((run['score'] for run in runs), default=None),
            recent_runs=runs[:10],
            earlier_runs=runs[10:],
        )

    @app.route('/account', methods=['GET', 'POST'])
    @login_required
    def account():
        action = request.form.get('action')
        name_form = DisplayNameForm(
            formdata=request.form if action == 'display_name' else None,
            display_name=current_user.display_name,
        )
        password_form = ChangePasswordForm(
            formdata=request.form if action == 'password' else None,
        )
        if action == 'display_name' and name_form.validate():
            with get_db() as db:
                updated = db.execute(
                    'UPDATE users SET display_name = ? WHERE id = ? AND session_version = ?',
                    (name_form.display_name.data, current_user.id, current_user.session_version),
                ).rowcount
            if not updated:
                session.clear()
                return redirect(url_for('login_view'))
            flash('Display name updated.')
            return redirect(url_for('account'))
        if action == 'password' and password_form.validate():
            db = get_db()
            row = db.execute(
                'SELECT password_hash FROM users WHERE id = ? AND session_version = ?',
                (current_user.id, current_user.session_version),
            ).fetchone()
            if row is None:
                session.clear()
                return redirect(url_for('login_view'))
            if check_password_hash(row['password_hash'], password_form.current_password.data):
                new_hash = generate_password_hash(password_form.new_password.data)
                with db:
                    updated = db.execute(
                        """UPDATE users SET password_hash = ?, session_version = session_version + 1
                           WHERE id = ? AND session_version = ?""",
                        (new_hash, current_user.id, current_user.session_version),
                    ).rowcount
                logout_user()
                session.clear()
                if updated:
                    flash('Password updated. Sign in again with your new password.')
                return redirect(url_for('login_view'))
            password_form.current_password.errors.append('Current password is incorrect.')
        status = 400 if request.method == 'POST' else 200
        return render_template('account.html', name_form=name_form, password_form=password_form), status

    @app.get('/api/csrf')
    @login_required
    def csrf_token():
        return jsonify(csrf_token=generate_csrf(), user_id=current_user.id)

    @app.post('/api/runs')
    @login_required
    def start_run():
        now = time.time()
        db = get_db()
        options = request.get_json(silent=True) if request.get_data() else {}
        if (not isinstance(options, dict) or set(options) - {'restart', 'mode', 'traffic'}
                or type(options.get('restart', False)) is not bool
                or options.get('mode', 'timed60-v2') not in ('timed60', 'timed60-v2')
                or options.get('traffic', 'medium') not in tuple(CATALOG['traffic'])):
            return jsonify(error='Choose Light, Medium, Heavy or Extreme for the 60-Second Challenge'), 400
        if options.get('mode') == 'timed60' and options.get('traffic') == 'extreme':
            return jsonify(error='Extreme requires the current 60-Second Challenge'), 400
        # Repeated start requests return the same pending ticket; expired tickets are discarded.
        with db:
            # Explicit new-game action abandons an unfinished ticket (including another tab).
            if options.get('restart'):
                db.execute('DELETE FROM runs WHERE user_id = ? AND completed_at IS NULL', (current_user.id,))
            db.execute('DELETE FROM runs WHERE user_id = ? AND completed_at IS NULL AND started_at < ?', (current_user.id, now - 300))
            db.execute('INSERT OR IGNORE INTO runs(id, user_id, started_at, mode, traffic) VALUES (?, ?, ?, ?, ?)',
                       (str(uuid4()), current_user.id, now, options.get('mode', 'timed60-v2'), options.get('traffic', 'medium')))
            row = db.execute('SELECT * FROM runs WHERE user_id = ? AND completed_at IS NULL', (current_user.id,)).fetchone()
        return jsonify(id=row['id'], mode=row['mode'], traffic=row['traffic'], **MODE_RULES[row['mode']], expires_at=row['started_at'] + 300), 201

    @app.post('/api/runs/<run_id>/abandon')
    @login_required
    def abandon_run(run_id):
        db = get_db()
        with db:
            db.execute('DELETE FROM runs WHERE id = ? AND user_id = ? AND completed_at IS NULL',
                       (run_id, current_user.id))
        return jsonify(abandoned=True)

    @app.get('/api/runs')
    @login_required
    def list_runs():
        rows = get_db().execute('SELECT * FROM runs WHERE user_id = ? AND completed_at IS NOT NULL ORDER BY completed_at DESC', (current_user.id,)).fetchall()
        return jsonify(runs=[dict(row) for row in rows])

    @app.get('/api/runs/<run_id>')
    @login_required
    def get_run(run_id):
        row = owned_run(run_id)
        return jsonify(dict(row))

    def owned_run(run_id):
        row = get_db().execute('SELECT * FROM runs WHERE id = ? AND user_id = ?', (run_id, current_user.id)).fetchone()
        if row is None:
            abort(404)
        return row

    @app.post('/api/runs/<run_id>/complete')
    @login_required
    def complete_run(run_id):
        row = owned_run(run_id)
        data = request.get_json(silent=True)
        if not isinstance(data, dict) or set(data) != {'score', 'elapsed_seconds', 'reason'}:
            return jsonify(error='Submit score, elapsed_seconds, and reason'), 400
        elapsed = data['elapsed_seconds']
        score = data['score']
        reason = data['reason']
        rules = MODE_RULES[row['mode']]
        duration = rules['duration_seconds']
        if (type(elapsed) not in (int, float) or not 0 < elapsed <= duration
                or not math.isfinite(elapsed) or type(score) is not int
                or not 0 <= score <= math.floor(rules['max_speed'] * elapsed)
                or reason not in ('collision', 'finished')
                or (reason == 'finished' and elapsed != duration)):
            return jsonify(error='Invalid duration, end reason, or score for this run'), 400
        if row['completed_at'] is not None:
            return jsonify(error='Run already completed'), 409
        now = time.time()
        wall_elapsed = now - row['started_at']
        # Pauses add wall time, not active time. Small tolerance covers timer precision.
        if wall_elapsed < elapsed - 0.25 or wall_elapsed > 300:
            return jsonify(error='Run timing is invalid or the five-minute ticket expired'), 400
        db = get_db()
        with db:
            changed = db.execute('UPDATE runs SET score = ?, completed_at = ? WHERE id = ? AND user_id = ? AND completed_at IS NULL', (data['score'], now, run_id, current_user.id)).rowcount
        if not changed:
            return jsonify(error='Run already completed'), 409
        return jsonify(id=run_id, score=data['score'], duration_seconds=elapsed), 200

    @app.cli.command('init-db')
    def init_db_command():
        """Create missing tables without deleting existing data."""
        init_db()
        print('Database initialized (existing data preserved).')

    with app.app_context():
        init_db()
    return app
