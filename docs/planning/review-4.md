# Review 4 · One highway, several challenges

**December 3, 2026 · local implementation for the December 6 review.** One highway supports three playable configurations today. Choose the 60-Second Challenge with Light, Medium or Heavy traffic. The next feature is Endless Survival with those same three settings, bringing the target to six. The 20-second game belongs to the [Review 3 record](/planning/integrated-build).

## What exists today

The starting revision is `967f970`, the Review 3 merge. The local `codex/review4-visual-upgrade` branch also has uncommitted driving and rendering changes. The following distinctions matter when demonstrating the project.

| Record | What to carry forward |
| --- | --- |
| [Specification](/planning/specification) | The five original stories cover a 20-second keyboard drive, private results and accounts. Preserve that workflow as historical evidence. Multiple modes need new selection, timing and persistence criteria. |
| [Engineering plan](/planning/engineering-plan) | The module boundaries match the code. The input experiment listed as open already ran. The shipping handler stayed simple. Ruff, ESLint and Playwright were proposals. |
| [Roadmap](/planning/roadmap) | Stages 1–3 have implementation evidence. The November checkpoints and issue #2 are history. Review 4 needs its own comparison, reviewer response and handoff. |
| [Experiments](/planning/experiments) | Stage 1's missing game and Stage 3's missing account settings describe those snapshots. E10 records five equivalent keyboard checks per implementation. The performance benchmark and physical controller matrix remain open. |
| [Game systems](/research/game-systems) | The early research predates working traffic, swept collisions, procedural vehicles and instanced scenery. The branch now also interpolates poses between simulation ticks, uses filtered road paint and shows brief impact feedback. |
| [Controllers](/research/controllers) | Keyboard driving, pause and replay have evidence. The proposed common mapping and physical Xbox/PlayStation checks are still open. |
| [Integrated Build](/planning/integrated-build) | The private dashboard already shows total runs, best score and recent results. Account settings already support display name and password changes. Review 4 adds a shared dark theme to the Flask pages. |

The prior local improvement pass reported 26 frontend and 58 backend tests passing, a successful Vite build and a scripted impact delay of about 425 ms. The owner liked the lower camera and reported lane shimmer on the first visual pass. The follow-up smoothing has scripted evidence. Human approval of its feel, a GPU benchmark, and new peer feedback are still pending.

## Current user stories and rules

| As a player, I want to… | Acceptance |
| --- | --- |
| Choose my challenge | Start or replay the 60-Second Challenge with Light, Medium or Heavy. Medium is the default. Show the selected difficulty as text while paused. Offer Resume Driving, Restart Run and Exit to Dashboard. Canceling either abandonment prompt keeps the same paused run; confirming discards it without a score. Restart keeps its difficulty. |
| Drive faster and still react | Full throttle reaches 50 m/s (180 km/h). Brake or change lanes to pass slower vehicles. A collision ends the run early and shows the existing impact cue. Pause freezes active time and distance. |
| Understand the result | Finish at exactly 60 active seconds or on collision. Score is whole meters traveled. Confirm one save, then show the mode and traffic with the owner's result. Preserve earlier scores and difficulty names. Label timed results with original or revised presets. |

## How three configurations share the highway

The shared `game-app/highway/rules.json` contains timed duration, maximum speed and traffic presets. Flask binds the selection to the authenticated run ticket and returns the rules. The UI starts the same simulation with that ticket on every run. Keyboard input, fixed-step simulation, interpolated rendering, swept collisions, car factory, environment and save/retry flow serve all three configurations.

| Traffic | Minimum front-to-back spacing | Target spawn interval* | Traffic cruising range | Mean cars within 105 m ahead |
| --- | ---: | ---: | ---: | ---: |
| Light | 32 m | 0.90 s | 19–29 m/s | 2.69 |
| Medium | 24 m | 0.55 s | 17–27 m/s | 3.40 |
| Heavy | 21 m | 0.36 s | 20–32 m/s | 4.02 |

\*The scheduler adds a small random delay and retries when space opens. Cars cruise independently until they reach the spacing floor behind another car. Checking separation across all lanes keeps cars from forming three-abreast walls. The spawner uses distance to the next vehicle rather than time remaining, so the same traffic logic can serve a longer game.

Density is the mean per simulation tick over 100 matched seeds for each preset, using a full-throttle driver that chooses a clear adjacent lane. The scripted driver finished all 300 runs. The owner found the original Heavy closer to Medium. Original Light, Medium and Heavy averaged 2.00, 2.69 and 3.40 respectively. Revised Heavy extends the distant queue with variable spacing. A 19 m candidate failed seed 3; the final 21 m setting passed the same driver. Human reaction time, road shimmer, and frame pacing still need playtesting on the target Mac.

## Saving and compatibility

Flask authorizes the owner and verifies CSRF on writes. The current client requests timed60-v2. Existing timed60 tickets and their stored difficulty names identify the original presets. Both use the same score rules. This revision uses the existing mode column; it requires no further database migration. Empty starts reuse a pending ticket; explicit replay issues a fresh one. Completion takes only score, active seconds and end reason. Flask looks up the ticket's mode to check finite elapsed time, finish time, integer distance at most floor(maximum speed × active seconds), wall time and five-minute expiry. One atomic update saves the result. The new ceiling is 3,000. These bounds cannot prove the client actually drove the route.

SQLite rebuilds the legacy runs table in one transaction, copies its original fields, labels old rows legacy20 with unknown traffic, and recreates the unique pending-run index. Existing pending legacy tickets can complete under their original rules. New starts cannot select legacy20. The local migration was rehearsed on a copy of the existing database and reopened before applying it locally. All original account and run fields matched, and integrity and foreign-key checks passed. The pre-migration backup is private under the ignored instance directory. For recovery, stop Flask and preserve any newer results before restoring a database backup.

## Steering and pause acceptance

A tap between simulation ticks registers once. Steering eases into a hold with a 65 ms time constant, releases with a 35 ms time constant, and responds faster while changing direction (28 ms). At 180 km/h the automated checks require a one-tick tap to move under 4 cm, full steering release to settle within 22 cm, and a reversal to change direction within two ticks. The camera and render interpolation use the existing poses.

The pause controls share keyboard and button resume. Restart requests a fresh ticket at the current difficulty. Confirmed exit removes only the current owner’s pending ticket before navigating. Completed scores cannot be removed by that action. The protected game shows a sign-in link only after an authentication error.

**December 3 verification.** 33 frontend tests and 65 backend tests passed using the test harness and temporary databases. Checks included the 300 seeded drives, a straight-line Heavy collision and adjacent-lane escape, tap/hold/release/reverse, keyboard pause/resume, canceled and confirmed restart/exit, replay, score persistence, versioned labels and ownership. Both the game and documentation production builds passed. The owner manually verified performance and saving on the preceding build. In the follow-up manual playtest, the owner reported smoother, more responsive steering and working traffic settings. The owner deferred further Heavy tuning to a later gameplay pass.

## Dashboard and account UI acceptance

- Dashboard shows total runs, best score, a Play Game action and access to Account Settings and Sign Out. Completed rows show score, mode, traffic preset generation and UTC date when applicable. Run IDs remain available through the existing API. The ten latest results are visible first, with older results in an expandable section and a clear empty state.
- Home, registration, login, account settings and application error pages use the same dark, gold-accented layout. Signed-in navigation offers My Results, Account Settings and the CSRF-protected Sign Out form. Signed-out navigation offers Register and Sign In.
- At desktop, 375 px and 390 px, keep headings, forms, navigation and result rows within the viewport. Keep keyboard focus visible and connect input errors and hints to their fields.

**December 3 verification.** All 66 Flask tests and 33 frontend tests passed. The game and documentation production builds also passed. The Flask suite covered template rendering, CSS delivery, a long and an empty result history, legacy and versioned labels, omitted run IDs, registration errors, and account feedback. It also exercised authentication, CSRF and private score access. Representative text and feedback contrast ratios on their backgrounds ranged from 8.96:1 to 14.67:1 by calculation. In-app browser checks used Flask-rendered pages with a disposable database. All seven layouts (home, sign-in, registration, account settings, error, empty results and 22-run history) fit at 1440, 375 and 390 px with no horizontal overflow. The earlier-results control opened with Enter and showed a visible focus outline at all three widths.

## Highway Racing homepage

The visible app name is Highway Racing across the Flask navigation, account page titles and game HUD. The homepage uses the existing dark and gold theme in a centered hero with a CSS highway illustration. Play Now opens the existing game route. Guests follow the existing sign-in redirect. Challenge and controls cards explain the 60-second run, three traffic difficulties and actual keyboard bindings. The signed-in personal best reads the highest completed score for the current account and links to My Results. An account with no completed runs sees a first-run prompt.

**December 4 verification.** The signed-in and guest homepages were checked in the in-app browser at 1440, 375 and 390 px using pages rendered by Flask with a disposable database. The title was centered and neither state overflowed horizontally. Play Now was reachable by Tab and showed a visible focus outline at all three widths. Desktop and phone screenshots were inspected for readability and spacing. Backend checks covered the Play Now route and sign-in redirect, the empty state, a valid zero score and isolation from another player’s score. The game and documentation production builds passed, along with 67 Flask tests and 33 frontend tests. Vite reported its existing game bundle size warning.

## Evidence and next steps

1. **Local checks.** Run frontend Vitest and the Vite production build from `game-app/frontend`, pytest from `game-app`, and the VitePress build at the root. The regression suite covers traffic spacing/density, collision and pause, timed completion, invalid scores, legacy migration, privacy, duplicate saves and account maintenance.
2. **Owner and peer playtests.** Compare the three settings at full speed on the same Mac. Test sustained steering, braking beside a truck, a deliberate impact, pause/resume, replay, and finding each difficulty in private history after signing back in. Check keyboard focus on the selector, 200% zoom, narrow layout and visible save errors. Record browser, viewport, pixel ratio, median/p95 frame time and draw calls from a warmed 60-second trace, especially on Heavy. Ask a classmate which change in traffic they actually noticed. Link the observation, decision, fix and retry. Earlier issue #2 is historical feedback.
3. **Next feature after stability: Endless Survival.** Use the same three presets and simulation. Count active time upward, save once on collision and let pause suspend the run. Before enabling Survival, define a renewable server ticket, longer score storage bounds, pause/session expiry and recovery on network failure. Test a run longer than five minutes, bounded vehicle count and save/retry. Survival is pending.
4. **Later work.** Test physical Xbox/PlayStation controllers with shared keyboard/controller commands and disconnect handling. Optional paints and environment palettes can follow. Keep the local setup guide, tested revision, measurements and reviewer evidence together for handoff. [Setup guide](https://github.com/jasdeepn24/is218-highway-game-research/tree/main/game-app) · [Hardware procedure](/research/controllers)
