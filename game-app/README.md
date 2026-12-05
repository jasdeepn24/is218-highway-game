# Highway Game — Integrated Build

Flask serves authentication, private results, the built Three.js game, and the JSON
API from one origin. Vite builds the frontend; no separate frontend server or CORS
configuration is needed. VitePress research documentation remains separate.

## Install and run on Mac

Use Python 3.13 and Node.js 22.12+ (verified with Python 3.13.0 / Node 24.11.1).
From the repository root:

```sh
cd game-app
# Only if .venv does not already exist:
python3 -m venv .venv
source .venv/bin/activate
python -m pip --isolated install --index-url https://pypi.org/simple -r requirements-dev.txt
cd frontend
npm ci
npm run build
cd ..
python -m flask --app highway run --host 127.0.0.1 --port 5000
```

Open http://127.0.0.1:5000 . If that port is occupied, use `--port 5050` and open
http://127.0.0.1:5050 instead. Use the same host/port throughout the journey.
After frontend edits, rerun `npm run build` and reload `/play/`.
`npm run dev` alone is not the integrated application.

## Verify the complete journey

1. Register a new username (3–32 ASCII letters, digits, underscores) and password
   (12–128 characters). Sign in with that account.
2. Select **Play Now** (or **Play Game** on the dashboard), choose Light, Medium, Heavy or Extreme traffic, then **Start driving**. W/Up accelerates,
   S/Down brakes, A/D or Left/Right steers. P/Escape or Pause pauses/resumes.
   Leaving the browser automatically pauses and clears held input.
3. Cover distance and avoid moving traffic for 60 active seconds, or hit traffic
   to end early. The game automatically submits the result and displays
   **Saved to your account. Score: …** only after server confirmation.
4. Open **My results**. Check the result, sign out, then sign in again:
   the same result must remain. Restarting Flask with the same database also
   preserves it. A second account should see only its own results.
5. In **Account settings**, change your display name or verify a password change.
   The password change requires your current password and signs out every session
   for your account. Sign in again with the new password to see your saved results.
6. While paused, choose Resume Driving, Restart Run or Exit to Dashboard. Restart and exit require confirmation and discard the pending score. Original and revised traffic settings are labeled separately in results. Replay for a new run. Pause partway through and confirm the timer/score stop;
   resume and finish within five minutes of starting.

If saving fails, the game says **Not saved** and offers **Retry saving**. Retry
uses the same run ID, so a lost HTTP response cannot create a second score. If your
session expired, use the **Sign in** link (new tab), log into the original account,
return, and retry. Keep the game tab open: unsaved results are in memory only.
Starting another run requires confirmation before discarding an unsaved result.

### Test Extreme with an Xbox One S

Restart Flask after a rules change and reload the homepage in Chrome. Tap X to activate the paired controller, then A on Play Now. On Traffic, tap right twice from Medium to reach Extreme. Move down to Start Driving and press A. Compare a Heavy and Extreme run using the same environment. At 180 km/h, check how early you can spot an open lane or decide to brake. Press Menu and verify **Traffic: Extreme**, then confirm Restart Run. Finish or crash, check the save message, and open My Results to verify **Extreme traffic (revised presets)**. Drive Again keeps Extreme selected in the same game page.

## Persistence and security

SQLite lives in `game-app/instance/highway.sqlite3`. Startup and optional
`python -m flask --app highway init-db` create missing tables without dropping data.
Startup adds the display-name and session-version columns to existing databases
without changing existing account values. Review 4 upgrades the runs table in a
transaction, preserving IDs, timestamps and scores. Older rows are labeled legacy
and have no recorded traffic setting. Previously issued legacy tickets retain the
20-second / 40 m/s completion rules. All new tickets use the 60-second challenge.

Werkzeug hashes passwords with salted scrypt. Flask-Login protects gameplay and
results; CSRF protects all writes, including logout. Ownership comes from the
session, never submitted user IDs. Sessions use HttpOnly, SameSite=Lax cookies and
a two-hour inactivity lifetime. `instance/secret.key` is generated owner-only on
first launch and reused. Instance data, secrets, `.venv`, caches, `node_modules`,
and `frontend/dist` are ignored by Git.

For HTTPS deployment, set `HIGHWAY_SECRET_KEY` in the environment/secret manager
and `HIGHWAY_HTTPS=1` for Secure cookies. `.env` files are not loaded automatically.
The Flask development server is local-only. Rate limiting, password recovery,
and revocation of copied cookies after ordinary sign-out remain outside this slice.

## Run API and timing

All API routes require login. Obtain `csrf_token` and `user_id` from `GET /api/csrf`;
send `X-CSRFToken` on writes with same-origin cookies. The frontend checks that a
retry still belongs to the original signed-in account.

- `POST /api/runs`: returns a server-issued `id`, `duration_seconds: 60`, `mode`, `traffic`, `max_speed`, and `expires_at`. Empty requests reuse a pending ticket; the game's explicit
  `{"restart":true,"mode":"timed60-v2","traffic":"medium"}` starts fresh and abandons the owner's unfinished ticket.
  Starting in a second tab therefore invalidates an unfinished run in the first.
- `POST /api/runs/<id>/complete`: accepts exactly
  `{"score":75,"elapsed_seconds":5,"reason":"collision"}`.
- `GET /api/runs`: the owner's completed runs only.
- `GET /api/runs/<id>`: the owner's run; nonexistent/other-owner IDs return 404.

`elapsed_seconds` is finite active simulation time, greater than zero and at most
60. `reason` is `collision` or `finished`; `finished` requires exactly 60 seconds.
Score is an integer from zero through `floor(50 * elapsed_seconds)` (maximum speed
50 m/s, one point per meter). Active time cannot exceed server wall time, allowing
0.25 seconds for timing precision. Collisions save immediately; pauses simply add
wall time. Tickets expire after five wall-clock minutes, including pauses and save
retries. Expired results are rejected explicitly; start another run after expiry.

The old score-only payload is rejected. Historical scores remain readable even if
they exceed the new bound. Duplicate completion returns 409; an atomic conditional
update prevents concurrent duplicates. The frontend reads back a duplicate's stored
score to confirm a successful prior save rather than claiming a second save.

These checks are practical validation, not anti-cheat. The server does not simulate
traffic and cannot prove a collision, actual input, distance, or pauses. A modified
client can fabricate a plausible result after waiting long enough. The 50 m/s bound
is deliberately conservative and does not model the acceleration curve.

## Tests and build

From `game-app/`:

```sh
.venv/bin/python -m pytest -q
cd frontend
npm test
npm run build
```

The 38 original backend test cases remain, with helpers/boundary expectations
updated for the timed challenge (3,000 maximum). Additional
integration checks cover early collisions, paused runs, invalid timing/reasons,
replay tickets, protected build routes, duplicate recovery, and account changes.
Frontend tests cover gameplay, traffic spacing, save retries, and the input comparison. Backend tests use temporary databases;
manual Chromium verification also uses an isolated temporary database.

Vite emits the existing >500 kB Three.js chunk warning (about 139 kB gzipped).
The build succeeds. Bluetooth controller support and hardware testing remain future work.

### Certificate issue investigated

The existing Python.org 3.13 installation reports no default CA file; its expected
OpenSSL certificate path is `/Library/Frameworks/Python.framework/Versions/3.13/etc/openssl/cert.pem`.
This is consistent with the previously reported Python certificate error, but the
original failing command/log was unavailable. The initial sandboxed installation
attempt here failed at DNS resolution, not TLS.

Installation succeeded using pip 24.2 with its default system trust support and an
explicit HTTPS PyPI index. No SSL checks were disabled and no `--trusted-host` flags
were used. Pip 24.2+ on Python 3.10+ uses system certificates as well as certifi:
https://pip.pypa.io/en/stable/topics/https-certificates/

If plain Python HTTPS calls still fail outside pip, run the official
`Install Certificates.command` bundled in `/Applications/Python 3.13/` for that
Python.org installation, then retry. That system-wide repair was not performed
here. For managed networks, use your administrator's approved CA bundle via
`PIP_CERT`; never bypass verification or download an untrusted certificate.
