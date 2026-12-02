# Integrated Build

**IS218 Creative Project · Review 3 · Jasdeep Nagra**

I built a three-lane highway game to connect a browser game to accounts and results that players can return to. Players drive around moving traffic for 20 active seconds or until they collide. The score is the distance driven in meters, rounded down.

[GitHub repository](https://github.com/jasdeepn24/is218-highway-game-research) · [Application setup](https://github.com/jasdeepn24/is218-highway-game-research/tree/main/game-app#install-and-run-on-mac) · [Local app](http://127.0.0.1:5000/) · [Career research site](https://jasdeepn24.github.io/is218-career-portfolio-research/)

Follow the setup guide to build the frontend and start Flask before opening the local app. GitHub Pages serves this research site.

## Try the workflow

1. **Register and sign in.** Create a test account, sign in, and choose **Play highway game**.
2. **Play and save.** Select **Start driving**. Use WASD or the arrow keys to drive and P or Esc to pause. Finish the timer or hit traffic, then wait for **Saved to your account**.
3. **Find your result again.** Open **My results** to see total runs, best score, and recent results. Sign out and sign back in to see the same score. A new account starts with an empty dashboard.
4. **Update your account.** In **Account settings**, edit your display name or change your password using your current password. A successful password change signs out all sessions for that account. Sign back in with the new password to see the same saved scores.

## Technologies and data

Three.js renders the game, JavaScript runs the simulation, and Vite bundles the frontend. Flask serves the game, manages sign-in and account settings, and validates score submissions. SQLite stores usernames, display names, password hashes, session versions, and run records with their owner, timestamps, and score. Flask derives run ownership from the signed-in session. The server checks score bounds, active duration, and duplicate completion. [Accounts and run API](/planning/accounts)

## Verification

**Automated · December 2, 2026.** All **58 pytest cases** and **26 Vitest cases** passed. The game production build passed with the existing bundle-size warning. Tests cover traffic, collisions, pause and replay, input, saved scores, and account updates. [Backend tests](https://github.com/jasdeepn24/is218-highway-game-research/blob/main/game-app/tests/test_backend.py) · [Frontend tests](https://github.com/jasdeepn24/is218-highway-game-research/tree/main/game-app/frontend/src)

| Check | Observed result |
| --- | --- |
| Wrong password | Wrong login credentials were rejected. An incorrect current password left the existing password and sessions valid. |
| Second user | Another account saw an empty dashboard. Attempts to read or complete the first account’s run returned 404. |
| Expired session | The test advanced the clock past the two-hour session lifetime. The API returned 401 and account settings redirected to sign-in. A fresh sign-in restored access. |
| Duplicate save | A second completion returned 409. The original score remained the only recorded result and the dashboard total stayed at one. |
| Account maintenance | The changed display name persisted after sign-in. Changing the password revoked prior sessions, rejected the old password, and preserved the saved result. |

**Manual.** The [November 19 Chrome walkthrough](/planning/experiments#stage-3-verification) covered registration, sign-in, pause and resume, saving both a collision and a 20-second finish, and retrieving both scores after signing in again. In my December 2 playtest, I saw traffic moving independently and found that driving felt better. The account-maintenance and negative cases above were checked through automated tests.

## Input experiment and AI assistance

The original keyboard handler and a test-only Strategy adapter each passed the same five tests. I kept the original because it already gives the game a small input interface and both versions behaved the same for keyboard play. Codex helped implement and test the build, prototype the alternative, and organize the evidence. I set the scope and playtested the game. [Experiment and reproduction command](/planning/experiments#e10)

## Peer feedback and next steps

In [issue #2](https://github.com/jasdeepn24/is218-highway-game-research/issues/2), `dlg309` asked for a clearer first-playable checklist and links to the experiment checks. I added the checklist and reported checking the published update. The issue records my follow-up, with no reviewer retest recorded.

The game runs locally. Score validation checks whether a submission is plausible, and the server does not replay the drive. Physical Bluetooth controller testing, mobile controls, and longer runs are future work.
