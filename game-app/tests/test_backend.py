import re
from contextlib import closing
from datetime import timedelta
import sqlite3
import pytest
from itsdangerous import TimestampSigner
from werkzeug.security import check_password_hash, generate_password_hash
from highway import create_app
from highway.db import get_db

PASSWORD = 'a strong password 123'
NEW_PASSWORD = 'a different password 456'


@pytest.fixture
def app(tmp_path):
    return create_app({'TESTING': True, 'SECRET_KEY': 'test-only-secret', 'DATABASE': str(tmp_path / 'test.sqlite3')})


@pytest.fixture
def client(app):
    return app.test_client()


def token(client, page='/login'):
    return re.search(r'name="csrf_token"[^>]*value="([^"]+)"', client.get(page).text).group(1)


def register(client, username='alice', password=PASSWORD):
    return client.post('/register', data={'username': username, 'password': password, 'csrf_token': token(client, '/register')})


def login(client, username='alice', password=PASSWORD):
    return client.post('/login', data={'username': username, 'password': password, 'csrf_token': token(client)})


def update_account(client, action, **fields):
    return client.post('/account', data={
        'action': action,
        'csrf_token': token(client, '/account'),
        **fields,
    })


def headers(client):
    return {'X-CSRFToken': client.get('/api/csrf').json['csrf_token']}


def start(client):
    return client.post('/api/runs', headers=headers(client)).json['id']


def age(app, run_id, seconds=21):
    with app.app_context():
        db = get_db()
        db.execute('UPDATE runs SET started_at = started_at - ? WHERE id = ?', (seconds, run_id))
        db.commit()


def complete(client, run_id, data=None):
    payload = {'score': 123, 'elapsed_seconds': 20, 'reason': 'finished'}
    if data is not None:
        payload = {**payload, **data} if isinstance(data, dict) and 'score' in data else data
    return client.post(f'/api/runs/{run_id}/complete', json=payload, headers=headers(client))



@pytest.fixture
def player(client):
    assert register(client).status_code == 302
    assert login(client).status_code == 302
    return client


def test_registration_hash_and_login(app, client):
    assert register(client).status_code == 302
    with app.app_context():
        row = get_db().execute('SELECT * FROM users').fetchone()
        assert row['password_hash'] != PASSWORD
        assert row['password_hash'].startswith('scrypt:')
        assert check_password_hash(row['password_hash'], PASSWORD)
    assert login(client).status_code == 302
    assert client.get('/dashboard').status_code == 200


@pytest.mark.parametrize('name', ['alice', 'ALICE', ' alice '])
def test_duplicate_users(client, name):
    register(client)
    assert register(client, name).status_code == 400


@pytest.mark.parametrize('name,password', [('ab', PASSWORD), ('a<script>', PASSWORD), ('a'*33, PASSWORD), ('alice', 'short'), ('alice', 'a'*129)])
def test_invalid_registration(client, name, password):
    assert register(client, name, password).status_code == 400


@pytest.mark.parametrize('name,password', [('alice', 'incorrect password'), ('nobody', PASSWORD)])
def test_login_failures(client, name, password):
    register(client)
    assert login(client, name, password).status_code == 400
    assert client.get('/api/runs').status_code == 401


def test_logout(player):
    assert player.get('/logout').status_code == 405
    assert player.post('/logout', headers=headers(player)).status_code == 302
    assert player.get('/api/runs').status_code == 401
    assert player.get('/dashboard').status_code == 302


@pytest.mark.parametrize('path', ['/register', '/login', '/logout', '/account', '/api/runs', '/api/runs/test/complete'])
def test_csrf_required(client, path):
    assert client.post(path).status_code == 400
    assert client.post(path, headers={'X-CSRFToken': 'invalid'}).status_code == 400


def test_unauthorized_requests(client):
    for path in ['/api/runs', '/api/runs/unknown', '/api/csrf']:
        assert client.get(path).status_code == 401
    csrf = token(client)
    for path in ['/api/runs', '/api/runs/unknown/complete']:
        assert client.post(path, headers={'X-CSRFToken': csrf}).status_code == 401
    assert client.get('/dashboard').status_code == 302
    assert client.get('/account').status_code == 302
    assert client.post('/account', data={
        'action': 'display_name', 'display_name': 'Anonymous', 'csrf_token': csrf,
    }).status_code == 302


def test_persistence_and_non_destructive_init(app, player):
    run_id = start(player)
    age(app, run_id)
    assert complete(player, run_id).status_code == 200
    restarted = create_app({'TESTING': True, 'SECRET_KEY': 'test-only-secret', 'DATABASE': app.config['DATABASE']})
    assert restarted.test_cli_runner().invoke(args=['init-db']).exit_code == 0
    fresh = restarted.test_client()
    assert login(fresh).status_code == 302
    assert fresh.get('/api/runs').json['runs'][0]['score'] == 123
    assert run_id in fresh.get('/dashboard').text


def test_ownership(app, player):
    run_id = start(player)
    age(app, run_id)
    other = app.test_client()
    register(other, 'bobby')
    login(other, 'bobby')
    assert other.get(f'/api/runs/{run_id}').status_code == 404
    assert complete(other, run_id).status_code == 404
    assert complete(player, run_id).status_code == 200
    assert other.get('/api/runs').json == {'runs': []}
    dashboard = other.get('/dashboard').text
    assert run_id not in dashboard
    assert '<dt>Total runs</dt><dd>0</dd>' in dashboard
    assert '<dt>Best score</dt><dd>—</dd>' in dashboard
    assert 'No completed runs yet.' in dashboard
    assert update_account(other, 'display_name', display_name='Bobby', user_id=1).status_code == 302
    assert 'Bobby’s results' in other.get('/dashboard').text
    assert 'alice’s results' in player.get('/dashboard').text
    for method in ['patch', 'put', 'delete']:
        assert getattr(other, method)(f'/api/runs/{run_id}', headers=headers(other)).status_code == 405


def test_duplicate_start_and_completion(app, player):
    run_id = start(player)
    assert start(player) == run_id
    age(app, run_id)
    assert complete(player, run_id).status_code == 200
    assert complete(player, run_id, {'score': 456}).status_code == 409
    assert player.get(f'/api/runs/{run_id}').json['score'] == 123
    assert len(player.get('/api/runs').json['runs']) == 1
    dashboard = player.get('/dashboard').text
    assert '<dt>Total runs</dt><dd>1</dd>' in dashboard
    assert '<dt>Best score</dt><dd>123</dd>' in dashboard
    assert dashboard.count(run_id) == 1
    assert start(player) != run_id


@pytest.mark.parametrize('data', [{}, {'score': -1}, {'score': 2001}, {'score': True}, {'score': 1.5}, {'score': '100'}, {'score': 10, 'user_id': 2}, [], {'score': None}])
def test_invalid_results(app, player, data):
    run_id = start(player)
    age(app, run_id)
    assert complete(player, run_id, data).status_code == 400
    assert player.get('/api/runs').json['runs'] == []


def test_timing_and_expiration(app, player):
    run_id = start(player)
    assert complete(player, run_id).status_code == 400
    age(app, run_id, 301)
    assert complete(player, run_id).status_code == 400
    assert start(player) != run_id
    assert complete(player, run_id).status_code == 404


@pytest.mark.parametrize('score', [0, 800])
def test_score_boundaries(app, player, score):
    run_id = start(player)
    age(app, run_id)
    assert complete(player, run_id, {'score': score}).status_code == 200


def test_database_foreign_keys(app):
    with app.app_context(), pytest.raises(sqlite3.IntegrityError):
        get_db().execute('INSERT INTO runs(id,user_id,started_at) VALUES (?, ?, ?)', ('bad', 999, 0))


def test_security_headers_and_cookies(client):
    register(client)
    response = login(client)
    cookie = response.headers['Set-Cookie']
    assert 'HttpOnly' in cookie and 'SameSite=Lax' in cookie
    assert response.headers['Cache-Control'] == 'no-store'
    assert "frame-ancestors 'none'" in response.headers['Content-Security-Policy']


def test_concurrent_duplicate_completion(app, player):
    from concurrent.futures import ThreadPoolExecutor
    run_id = start(player)
    age(app, run_id)
    clients = [app.test_client(), app.test_client()]
    for client in clients:
        login(client)
    csrf_headers = [headers(client) for client in clients]
    def submit(index):
        return clients[index].post(f'/api/runs/{run_id}/complete', json={'score': 123, 'elapsed_seconds': 20, 'reason': 'finished'}, headers=csrf_headers[index]).status_code
    with ThreadPoolExecutor(max_workers=2) as executor:
        assert sorted(executor.map(submit, [0, 1])) == [200, 409]
    assert len(player.get('/api/runs').json['runs']) == 1


def test_malformed_json_and_missing_run(player):
    run_id = start(player)
    assert player.post(f'/api/runs/{run_id}/complete', data='{broken', content_type='application/json', headers=headers(player)).status_code == 400
    assert complete(player, 'unknown').status_code == 404


def test_login_rotates_csrf_and_logout_clears_session(client):
    register(client)
    old_token = token(client)
    login(client)
    assert client.post('/api/runs', headers={'X-CSRFToken': old_token}).status_code == 400
    client.post('/logout', headers=headers(client))
    with client.session_transaction() as session:
        assert '_user_id' not in session


def test_integrated_early_collision_and_returning_player(app, player):
    run_id = start(player)
    age(app, run_id, 5)
    result = {'score': 75, 'elapsed_seconds': 5, 'reason': 'collision'}
    assert complete(player, run_id, result).status_code == 200
    assert complete(player, run_id, result).status_code == 409
    player.post('/logout', headers=headers(player))
    assert player.get(f'/api/runs/{run_id}').status_code == 401
    assert login(player).status_code == 302
    assert player.get(f'/api/runs/{run_id}').json['score'] == 75
    assert run_id in player.get('/dashboard').text


def test_paused_run_uses_active_time(app, player):
    run_id = start(player)
    age(app, run_id, 90)  # 20 seconds driving plus 70 seconds paused.
    assert complete(player, run_id, {'score': 500, 'elapsed_seconds': 20, 'reason': 'finished'}).status_code == 200


@pytest.mark.parametrize('data', [
    {'score': 0, 'elapsed_seconds': 0, 'reason': 'collision'},
    {'score': 0, 'elapsed_seconds': True, 'reason': 'collision'},
    {'score': 0, 'elapsed_seconds': float('nan'), 'reason': 'collision'},
    {'score': 0, 'elapsed_seconds': 10**400, 'reason': 'collision'},
    {'score': 0, 'elapsed_seconds': 21, 'reason': 'collision'},
    {'score': 0, 'elapsed_seconds': 5, 'reason': 'finished'},
    {'score': 201, 'elapsed_seconds': 5, 'reason': 'collision'},
    {'score': 0, 'elapsed_seconds': 5, 'reason': 'invented'},
])
def test_integrated_result_validation(app, player, data):
    run_id = start(player)
    age(app, run_id, 25)
    assert complete(player, run_id, data).status_code == 400
    assert player.get('/api/runs').json['runs'] == []


def test_active_time_cannot_exceed_wall_time(player):
    run_id = start(player)
    assert complete(player, run_id, {'score': 50, 'elapsed_seconds': 5, 'reason': 'collision'}).status_code == 400


def test_explicit_replay_abandons_only_own_pending_ticket(app, player):
    old = start(player)
    other = app.test_client()
    register(other, 'second')
    login(other, 'second')
    other_id = start(other)
    response = player.post('/api/runs', json={'restart': True}, headers=headers(player))
    assert response.status_code == 201 and response.json['id'] != old
    assert player.get(f'/api/runs/{old}').status_code == 404
    assert other.get(f'/api/runs/{other_id}').status_code == 200


def test_game_routes_require_login_and_serve_build(tmp_path):
    build = tmp_path / 'dist'
    (build / 'assets').mkdir(parents=True)
    (build / 'index.html').write_text('<h1>game build</h1>')
    (build / 'assets' / 'game.js').write_text('export const game = true;')
    app = create_app({'TESTING': True, 'SECRET_KEY': 'test', 'DATABASE': str(tmp_path / 'routes.sqlite3'), 'FRONTEND_DIST': str(build)})
    client = app.test_client()
    assert client.get('/play/').status_code == 302
    assert client.get('/play/assets/game.js').status_code == 302
    register(client)
    login(client)
    assert 'game build' in client.get('/play/').text
    assert 'export const' in client.get('/play/assets/game.js').text
    assert client.get('/play/assets/../index.html').status_code == 404
    (build / 'index.html').unlink()
    assert client.get('/play/').status_code == 503


def test_dashboard_orders_results_and_counts_all_completed_runs(app, player):
    pending = start(player)
    with app.app_context(), get_db() as db:
        user_id = db.execute('SELECT id FROM users WHERE username = ?', ('alice',)).fetchone()['id']
        db.executemany(
            'INSERT INTO runs (id, user_id, started_at, completed_at, score) VALUES (?, ?, 0, ?, ?)',
            [(f'result-{index:02}', user_id, index, 500 - index) for index in range(1, 12)],
        )

    dashboard = player.get('/dashboard').text
    assert '<dt>Total runs</dt><dd>11</dd>' in dashboard
    assert '<dt>Best score</dt><dd>499</dd>' in dashboard
    recent, earlier = dashboard.split('<summary>Earlier results</summary>')
    assert recent.index('result-11') < recent.index('result-02')
    assert 'result-01' not in recent and 'result-01' in earlier
    assert pending not in dashboard


def test_display_name_update_persists_and_escapes_html(player):
    assert update_account(player, 'display_name', display_name='  ').status_code == 400
    assert update_account(player, 'display_name', display_name='x' * 41).status_code == 400
    assert update_account(player, 'display_name').status_code == 400
    assert update_account(player, 'display_name', display_name='  Driver <One>  ').status_code == 302
    assert player.post('/logout', headers=headers(player)).status_code == 302
    assert login(player).status_code == 302
    assert 'Driver &lt;One&gt;’s results' in player.get('/dashboard').text
    assert 'Signed in as alice' in player.get('/account').text


def test_wrong_current_password_preserves_password_and_sessions(app, player):
    second = app.test_client()
    assert login(second).status_code == 302
    response = update_account(player, 'password', current_password='incorrect password', new_password=NEW_PASSWORD)
    assert response.status_code == 400
    assert 'Current password is incorrect.' in response.text
    assert player.get('/api/runs').status_code == 200
    assert second.get('/api/runs').status_code == 200
    assert login(app.test_client(), password=NEW_PASSWORD).status_code == 400
    assert login(app.test_client()).status_code == 302


def test_password_change_revokes_all_old_sessions_and_keeps_results(app, player):
    run_id = start(player)
    age(app, run_id)
    assert complete(player, run_id).status_code == 200
    assert update_account(player, 'display_name', display_name='Night Driver').status_code == 302

    second = app.test_client()
    assert login(second).status_code == 302
    other = app.test_client()
    assert register(other, 'bobby').status_code == 302
    assert login(other, 'bobby').status_code == 302
    old_session = app.test_client()
    cookie_name = app.config['SESSION_COOKIE_NAME']
    old_session.set_cookie(cookie_name, player.get_cookie(cookie_name).value)

    response = update_account(player, 'password', current_password=PASSWORD, new_password=NEW_PASSWORD)
    assert response.status_code == 302
    assert response.location == '/login'
    assert 'Password updated.' in player.get(response.location).text
    assert player.get('/api/runs').status_code == 401
    assert second.get('/dashboard').location == '/login'
    assert old_session.get(f'/api/runs/{run_id}').status_code == 401
    assert other.get('/api/runs').status_code == 200
    assert login(player).status_code == 400
    assert login(player, password=NEW_PASSWORD).status_code == 302
    dashboard = player.get('/dashboard').text
    assert 'Night Driver’s results' in dashboard
    assert run_id in dashboard
    assert '<dt>Best score</dt><dd>123</dd>' in dashboard


def test_expired_session_requires_login_again(app, player, monkeypatch):
    issued_at = TimestampSigner(b'test').get_timestamp()
    lifetime = app.config['PERMANENT_SESSION_LIFETIME']
    assert lifetime == timedelta(hours=2)
    monkeypatch.setattr(TimestampSigner, 'get_timestamp', lambda self: issued_at + int(lifetime.total_seconds()) + 1)

    assert player.get('/api/runs').status_code == 401
    assert player.get('/account').location == '/login'
    assert login(player).status_code == 302
    assert player.get('/api/runs').status_code == 200


def test_migration_preserves_legacy_accounts_scores_and_later_updates(tmp_path):
    database = tmp_path / 'legacy.sqlite3'
    with closing(sqlite3.connect(database)) as db, db:
        db.executescript("""
            CREATE TABLE users (
                id INTEGER PRIMARY KEY,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL
            );
            CREATE TABLE runs (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id),
                started_at REAL NOT NULL,
                completed_at REAL,
                score INTEGER CHECK(score BETWEEN 0 AND 2000),
                CHECK ((completed_at IS NULL AND score IS NULL) OR
                       (completed_at IS NOT NULL AND score IS NOT NULL))
            );
        """)
        db.execute('INSERT INTO users VALUES (?, ?, ?)', (42, 'alice', generate_password_hash(PASSWORD)))
        db.execute('INSERT INTO runs VALUES (?, ?, ?, ?, ?)', ('old-run', 42, 0, 20, 1600))

    config = {'TESTING': True, 'SECRET_KEY': 'test-only-secret', 'DATABASE': str(database)}
    client = create_app(config).test_client()
    assert login(client).status_code == 302
    assert 'alice’s results' in client.get('/dashboard').text
    assert update_account(client, 'display_name', display_name='Veteran').status_code == 302
    assert update_account(client, 'password', current_password=PASSWORD, new_password=NEW_PASSWORD).status_code == 302

    restarted = create_app(config).test_client()
    assert login(restarted, password=NEW_PASSWORD).status_code == 302
    dashboard = restarted.get('/dashboard').text
    assert 'Veteran’s results' in dashboard
    assert 'old-run' in dashboard
    assert '<dt>Best score</dt><dd>1600</dd>' in dashboard
