# Review 4 · One highway, several challenges

**Local build for the December 6 review.** The 60-Second Challenge offers Light, Medium, Heavy and Extreme. Endless Survival is planned. The 20-second game belongs to the [Review 3 record](/planning/integrated-build).

## What exists today

The starting revision is `967f970`, the Review 3 merge. Checkpoint `5187886` was committed and pushed on `codex/review4-visual-upgrade`. It includes the 60-second challenge, revised traffic and steering, chase camera, crash feedback, account pages and Highway Racing homepage. The graphics pass below builds on that checkpoint.

| Record | What to carry forward |
| --- | --- |
| [Specification](/planning/specification) | The five original stories cover a 20-second keyboard drive, private results and accounts. Preserve that workflow as historical evidence. Multiple modes need new selection, timing and persistence criteria. |
| [Engineering plan](/planning/engineering-plan) | The module boundaries match the code. The input experiment listed as open already ran. The shipping handler stayed simple. Ruff, ESLint and Playwright were proposals. |
| [Roadmap](/planning/roadmap) | Stages 1–3 have implementation evidence. The November checkpoints and issue #2 are history. Review 4 needs its own comparison, reviewer response and handoff. |
| [Experiments](/planning/experiments) | Stage 1's missing game and Stage 3's missing account settings describe those snapshots. E10 records five equivalent keyboard checks per implementation. The performance benchmark and physical controller matrix remain open. |
| [Game systems](/research/game-systems) | The early research predates working traffic, swept collisions, procedural vehicles and instanced scenery. The branch now also interpolates poses between simulation ticks, uses filtered road paint and shows brief impact feedback. |
| [Controllers](/research/controllers) | Keyboard driving, pause and replay have evidence. Standard-mapped controller input now has simulated coverage. Physical Xbox and PlayStation checks remain open. |
| [Integrated Build](/planning/integrated-build) | The private dashboard already shows total runs, best score and recent results. Account settings already support display name and password changes. Review 4 adds a shared dark theme to the Flask pages. |

The prior local improvement pass reported 26 frontend and 58 backend tests passing, a successful Vite build and a scripted impact delay of about 425 ms. The owner liked the lower camera and reported lane shimmer on the first visual pass. The follow-up smoothing has scripted evidence. Human approval of its feel, a GPU benchmark, and new peer feedback are still pending.

## Current user stories and rules

| As a player, I want to… | Acceptance |
| --- | --- |
| Choose my challenge | Start or replay the 60-Second Challenge with Light, Medium, Heavy or Extreme. Medium is the default. Show the selected difficulty as text while paused. Offer Resume Driving, Restart Run and Exit to Dashboard. Canceling either abandonment prompt keeps the same paused run; confirming discards it without a score. Restart keeps its difficulty. |
| Drive faster and still react | Full throttle reaches 50 m/s (180 km/h). Brake or change lanes to pass slower vehicles. A collision ends the run early and shows the existing impact cue. Pause freezes active time and distance. |
| Understand the result | Finish at exactly 60 active seconds or on collision. Score is whole meters traveled. Confirm one save, then show the mode and traffic with the owner's result. Preserve earlier scores and difficulty names. Label timed results with original or revised presets. |

## How four configurations share the highway

The shared `game-app/highway/rules.json` contains timed duration, maximum speed and traffic presets. Flask binds the selection to the authenticated run ticket and returns the rules. The UI starts the same simulation with that ticket on every run. Keyboard input, fixed-step simulation, interpolated rendering, swept collisions, car factory, environment and save/retry flow serve all four configurations.

| Traffic | Minimum front-to-back spacing | Target spawn interval* | Traffic cruising range | Mean cars within 105 m ahead |
| --- | ---: | ---: | ---: | ---: |
| Light | 32 m | 0.90 s | 19–29 m/s | 2.69 |
| Medium | 24 m | 0.55 s | 17–27 m/s | 3.40 |
| Heavy | 21 m | 0.36 s | 20–32 m/s | 4.02 |
| Extreme | 18 m | 0.25 s | 24–32 m/s | 4.87 |

\*The scheduler adds a small random delay and retries when space opens. Cars cruise independently until they reach the spacing floor behind another car. Checking separation across all lanes keeps cars from forming three-abreast walls. The spawner uses distance to the next vehicle rather than time remaining, so the same traffic logic can serve a longer game.

Density is the mean per simulation tick over 100 matched seeds for each preset, using a full-throttle driver that chooses a clear adjacent lane. The scripted driver finished all 300 runs in the original three-preset comparison. The owner found the original Heavy closer to Medium. Original Light, Medium and Heavy averaged 2.00, 2.69 and 3.40 respectively. Revised Heavy extends the distant queue with variable spacing. A 19 m candidate failed seed 3; the final 21 m setting passed the same driver. Human reaction time, road shimmer, and frame pacing still need playtesting on the target Mac.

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

## December 4 graphics playtest build

The orange coupe remains the default. Its reshaped nose, rear haunches, separate bumper profiles and tapered spoiler give the body a clearer silhouette. Graded glass, window pillars, inset lamp trim and five-spoke rims add definition. Traffic uses the same construction with two passenger-car profiles and a taller cargo truck with rear door hardware. Parts with the same paint are merged once per model. Spawned traffic references shared geometry and materials.

The asphalt tile includes subtle wheel paths and lighter paved edges. The lane paint still shares that mipmapped texture. Folded guardrails, textured grass, irregular conifers, broadleaf trees and two connected mountain ridges add depth. Both skies use the same world, instanced trees, fog and two lights. Daytime has cooler sky fill. Sunset lowers and warms the sunlight and matches the horizon and fog to a warmer sky.

Before starting or replaying, select Daytime or Sunset and Orange, Red, Blue or White. These settings preview immediately, stay selected on pause, restart and replay in the same page, and never enter a ticket or saved result. The player has its own paint material. There are no new external assets or dependencies.

### Renderer comparison

The local in-app browser rendered each production-built scene at 1280 × 720 CSS pixels, device pixel ratio 2. An isolated fixture placed six traffic vehicles (including two trucks) across the three lanes from 8 to 128 m ahead. It advanced the road by 50/60 m per rendered frame and kept the vehicle positions fixed for a repeatable view. Each sample discarded warm-up and measured 240 animation-frame intervals. Counts come from Three.js after rendering.

| Measure | Checkpoint 5187886 | Graphics pass |
| --- | ---: | ---: |
| Draw calls | 76 | 70 |
| Triangles submitted | 15,678 | 17,168 |
| Renderer geometry count | 25 | 26 |
| Median frame interval | 33.3 ms | 33.3 ms |
| 95th percentile interval | 33.9 ms | 33.8 ms |

The additional model and foliage detail cost about 9.5% more triangles. The shared paint meshes saved draw calls. Frame pacing was similar in this short comparison. These are browser frame intervals with a fixed traffic layout. A full Heavy run in foreground Chrome, GPU-only timings and the 60 FPS target still need hardware verification. Dynamic shadows, reflections, postprocessing and imported models were deferred.

### Verification and handoff

- 35 frontend tests and 67 Flask tests passed. Checks include shared traffic geometry, player-only paint, preset inheritance on restart and replay, the 60-second completion payload, save confirmation, pause, traffic, collisions, and account-owned results. Frontend lifecycle tests use a mocked API. Flask tests use temporary databases.
- The Vite game and VitePress documentation production builds passed. Vite retained its existing chunk-size warning. The game JavaScript bundle was 143.66 kB gzipped.
- The pre-run screen rendered at desktop and phone widths. The 375 and 390 px layouts had no horizontal overflow. Sunset and Blue were selected in the browser. A daytime traffic fixture was inspected from the chase camera.
- For the owner playtest, rebuild the frontend, start Flask and open Play Now. Compare orange/Daytime and blue/Sunset on Heavy at full speed. Look for distant lane shimmer, roadside seams, traffic visibility and stutter while steering. Try a confirmed restart, then hit traffic, check the saved result, and replay with the same appearance.

## December 4 controller integration

Xbox One S on macOS Chrome is the first hardware target. The game polls the standard Gamepad API once per render frame and reads the resulting drive values on the existing simulation ticks. Axis 0 steers with a rescaled 14% dead zone. RT (7) and LT (6) provide proportional acceleration and braking. Digital keys keep their original steering response and full-strength rates.

Menu (9) pauses or resumes. A (0) activates the focused action, B (1) cancels or goes back, D-pad up/down (12/13) moves focus and left/right (14/15) changes options. The game uses the existing selectors and buttons for traffic, appearance and replay. Restart, exit and discarding an unsaved result use a modal dialog with initial focus on Cancel. Keyboard Tab, Enter and Escape remain available in the dialog.

Disconnecting the active controller, hiding the tab or leaving the window pauses driving and clears inputs. On reconnect the first sample establishes a button baseline. A resume requires an explicit action, and analog driving rearms after neutral stick and triggers. Unknown layouts keep keyboard fallback. The connection indicator reports the current state.

**Verification.** 43 frontend tests and 67 Flask tests passed, including simulated controller inputs, menu navigation, explicit resume after disconnect, held-input clearing, score saving and replay. The game and documentation production builds passed with the existing game chunk warning. This initial automated pass preceded the owner’s physical test. Pair the Xbox One S in macOS Bluetooth settings, open Play Now in foreground Chrome on localhost, then press and release a controller button. Before committing, check partial trigger pressure, centered stick drift, reconnects, confirmed and canceled abandonment, and a saved run at 180 km/h. [Mappings, setup and physical test steps](/research/controllers)

### Controller-only navigation follow-up

On the Xbox One S over Bluetooth in Mac Chrome, the owner could steer, accelerate, brake, pause, resume and restart. Play Now needed the mouse. Setup choices, paused menu options, Exit and My Results were unreliable. Earlier tests used mock focus targets and skipped the Flask pages.

The homepage, dashboard and forms now detect the controller on each page. A visible outline follows the D-pad. A activates the selected link or button and stays on a focused selector. The game establishes focus on Traffic, Resume Driving, Drive Again or Cancel when the corresponding menu opens. My Results links to recent scores and Dashboard opens the same page at the top.

44 frontend tests, 68 Flask tests and both production builds passed. The game build retained its bundle-size warning. A Chrome fixture exercised the rendered menus and page transitions using simulated controller input and mocked run responses. The owner’s account was used only for read-only navigation. The physical retest still needs to cover menu focus, held A during navigation, cancellation, disconnect/reconnect and a saved race on the actual Mac. [Controller test steps and evidence](/research/controllers)

## Earlier Extreme traffic playtest build

Extreme uses the shared lane assignment, queue spacing and swept collision checks. Its 18 m minimum applies across lanes, even when one car catches another. Opening traffic spawns at least 40 m ahead and later arrivals at least 113 m ahead. Current timed tickets accept Extreme. Older tickets retain the difficulty labels from their version, and SQLite already stores difficulty as text.

| Seeds 1–100, 60 seconds per drive | Heavy | Extreme |
| --- | ---: | ---: |
| Average vehicles within 105 m ahead | 4.02 | 4.87 |
| Lane changes selected per drive | 35.23 | 38.67 |
| Peak active traffic vehicles | 9 | 11 |
| Scripted finishes | 100/100 | 100/100 |

The full-throttle driver checked exact positions every simulation tick and steered into clear adjacent lanes. It found a route for each sampled run. Human reaction time, visibility in Sunset and how often a player chooses to brake still need a physical playtest.

A foreground Chrome comparison used Daytime at 1960 × 945 CSS pixels, device pixel ratio 1.5. Both samples used seed 42, advanced 15 simulated seconds before rendering, and discarded the first 60 rendered frames. Over the next 240 frames per preset, Heavy measured 16.7 ms median and 17.7 ms p95, with 78 median draw calls (62–80). Extreme measured 16.7 ms median and 17.6 ms p95, with 87 median draw calls (78–95). The fixture advanced one simulation tick per rendered frame. This short sample excludes the full-race UI.

Verification covered the existing presets, spawn distances and spacing, Extreme selection with simulated D-pad input, pause, restart, replay, ticket validation and the dashboard label. The full suites passed (46 frontend and 69 Flask tests), along with the game and documentation builds. Physical Xbox One S testing of Extreme is pending.

## Console menu requirements and acceptance criteria

The owner’s Xbox One S playtest in Mac Chrome confirmed driving felt good. D-pad traversal alone could not reach informational content, A did not open a picker, and B did not retrace a page visit. The following requirements guide the next implementation.

| Player story | Design and acceptance check |
| --- | --- |
| Point at an action | On Flask pages and idle, paused or finished game screens, moving the left stick shows a viewport-bound cursor. Center drift causes no movement. A activates only the enabled control under its tip, once per press. A over empty space does nothing. Hovering must preserve typing focus. |
| Read the whole page | Right-stick Y scrolls in both directions at a bounded speed, including over plain text. Reach both ends of a long page. A scrollable panel or open dialog takes precedence over the page behind it. |
| Switch input methods | D-pad input returns to visible focus navigation. Native mouse and keyboard still work. No cursor or menu scrolling during driving. After blur, reconnect or a menu transition, held inputs must settle before acting again. |
| Choose a setting | Controller A on Traffic, Environment or Car Color opens a named modal with every option visible. Distinguish the saved choice from focus. D-pad up/down or cursor+A chooses. B or Escape cancels without changing the value. Restore focus to the selector and retain mouse/keyboard select behavior. |
| Back out safely | B first dismisses a picker or cancels a confirmation. In pause it resumes, during driving it cannot leave the race. Otherwise return to a known same-origin app page by GET, with home as fallback. Never replay a form or trigger sign-out. Ask before discarding an unsaved result. |

Use the existing standard-mapping reader, native controls and shared menu code. Verify with simulated axes and button edges, rendered browser interactions and the existing gameplay/account suites. Record physical retesting separately.

### Console menu verification results

The December 5 verification ran on the local Review 4 branch. All 51 frontend tests and 69 Flask tests passed. The game and VitePress production builds passed, and `git diff --check` reported no whitespace errors. The game build retained its existing chunk-size warning.

| Acceptance area | Observed result |
| --- | --- |
| Point and scroll | Simulated sticks moved the cursor and scrolled a long Flask homepage to both ends. A over the heading stayed put. A on Play Now loaded the game. Unit checks exercised drift, viewport bounds and blank-space activation. |
| Pick and cancel | Chrome showed all four Traffic choices. B restored Medium and focus. A confirmed Extreme. Cursor+A chose Sunset and the D-pad selected Red. |
| Drive and pause | The cursor stayed hidden while driving. B kept the race active. Disconnect paused it, and reconnect with Menu held kept it paused. B canceled Exit and a separate confirmed Restart opened a fresh run. |
| Results and page history | The real Flask API saved the test run to a temporary database. My Results showed Extreme traffic. From Account Settings, B retraced the visit to the dashboard. Automated checks also covered external referrers, logout and direct-entry fallback. |
| Mouse and keyboard | A mouse click opened Account Settings. The display-name field accepted typing and Tab advanced to its submit button. |

The walkthrough used simulated Gamepad API inputs in Chrome. The owner’s earlier physical driving feedback is recorded separately. Cursor precision, stick drift, scrolling comfort and Bluetooth reconnect behavior still need the Xbox One S playtest. [Mappings and Mac playtest steps](/research/controllers)

## Xbox on-screen keyboard {#xbox-on-screen-keyboard}

**Implemented locally · Xbox retest pending.** The existing Xbox menu controls support focus and pointer navigation. In the owner's physical Xbox One S playtest, sign-in and account creation still required the computer keyboard for text entry. Earlier Chrome verification covered menu navigation and ordinary typing. The original acceptance checks follow.

**Player story.** As a player using an Xbox One S controller in Chrome on Mac, I want to register, sign in, and update my account without reaching for the computer keyboard.

**Technical approach.** Add one shared keyboard dialog for eligible fields on the existing Flask login, registration, and account settings pages. Open it with A on a focused or pointed-at field. Reuse the standard-mapping Gamepad API reader, button-edge handling, and virtual cursor. Use a labeled dialog with native buttons and visible focus. Offer lowercase and uppercase ASCII letters, digits, printable ASCII punctuation, space, Backspace, Done, and Cancel. The native input remains available for existing credentials and names containing other characters. Move between keys with the D-pad or point with the left stick. A activates a key. B or Escape cancels and restores field focus. Done applies the edit and restores focus. Submission stays a separate action on the existing form button.

Keep credentials in the page's transient form/edit state. Password inputs and any edit preview must stay masked, including for assistive technology. Clear the temporary edit when the dialog closes, and keep credentials out of URLs, logs, telemetry, and browser storage. Use the existing field rules, validation, account routes, session handling, and password-change flow. Ordinary browser typing and mouse interaction remain available.

| ID | Acceptance check |
| --- | --- |
| KB1 | With a physical Xbox One S in Mac Chrome, complete registration, sign-in, display-name update, and password change. Sign in again with the new password. Use dummy credentials in recorded evidence. |
| KB2 | With both D-pad and left-stick pointer, enter mixed-case text and exercise digits, symbols, space and Backspace. Verify all printable ASCII keys are reachable, including underscore for usernames and punctuation for passwords and display names. Existing values containing other characters remain editable with native input. One A press produces one action. |
| KB3 | Done applies the edited value without submitting. B and Escape discard unapplied edits. Each close returns focus to the opening field. Disconnect/reconnect and held A cause zero unintended edits or submissions. |
| KB4 | Verify password masking throughout, including the keyboard preview and accessible announcements. Review storage, URLs and logging for zero captured credentials. Confirm invalid credentials and invalid edits still trigger the existing validation and errors. |
| KB5 | Check named controls, visible focus, Tab/Shift+Tab containment while open, Escape, and focus return. With a mouse and physical keyboard, direct entry, autofill where available, and normal form submission still work. |

## Improved Extreme traffic {#improved-extreme-traffic}

**Implemented locally · Xbox retest pending.** Extreme already exists. The earlier 100-seed comparison measured density and completion with a driver that steered. The owner later reported that holding full acceleration still felt too forgiving in physical play. The matched baseline and results appear below.

**Player story.** As an Extreme driver, I want believable traffic that forces me to plan overtakes or slow down, with enough warning and room to react.

**Technical approach.** Capture the current Extreme baseline before editing. Keep the current driving controls, scoring, 60-second challenge, collision rules and renderer. Scope traffic generation changes to Extreme. Try staggered groups across lanes with varied speeds and readable gaps, including slower vehicles that can be followed safely or overtaken through an adjacent gap. Validate spacing against vehicle dimensions and closing speed. Bound spawn attempts and active vehicles. Reject a pattern when it would leave an attentive player without a feasible brake or lane-change path. Preserve the Light, Medium and Heavy presets and behavior. Keep existing saved scores, ownership, difficulty labels and result handling compatible.

The approved targets follow. Run before and after on the same 100 fixed seeds, starting each test from the same game state and at the same simulation step. Record the baseline before tuning. Use the same viewport and browser conditions for the separate frame-time comparison.

| ID | Acceptance check |
| --- | --- |
| EX1 | With full acceleration, zero steering and zero braking from the normal centered start, finish at most 50 of 100 runs and reduce the finish count by at least 20 runs if baseline allows. If baseline finishes fewer than 20 runs, halve its finish count, rounded down, and compare a full-throttle driver that can steer as a second measure. Log counts and seeds. |
| EX2 | In at least 90 of 100 seeds, observe a slower lead vehicle that full throttle would catch and either a viable adjacent opening or room to brake and follow. Check the new encounters for cross-lane overlap, same-lane spacing, and a response window of at least 1.0 second from first readable approach at 180 km/h before action is required. Validate a route using normal steering/braking and visible traffic, including a scripted driver with a 1.0-second delay that finishes at least 95 of 100 seeds. Investigate every failure and fix any forced collision. |
| EX3 | For Light, Medium and Heavy, compare preset values and seeded vehicle sequences against baseline. Require identical results. Complete and save a new Extreme run and confirm earlier scores, labels and ownership still work. |
| EX4 | On the same Mac and Chrome setup, compare three full 60-second driving samples per build at the same viewport, pixel ratio, inputs and seeds. Record frame-time median, p95, active-vehicle peaks and draw calls. Target p95 within 10% of baseline and verify the active-vehicle cap. Play three Extreme runs with the Xbox One S and record braking, overtaking, visibility and any surprise collisions. |

## Planned implementation and handoff

[Issue #7](https://github.com/jasdeepn24/is218-highway-game/issues/7) tracks both stages. The account journey passed in Chrome before traffic tuning began. Keep the issue open for owner playtesting and link the changes when approved for commit.

### Local verification for issue #7

**Keyboard (KB1–KB5).** Chrome on Mac used a simulated standard controller and a temporary Flask database. Registration, sign-in, display-name persistence, password change and sign-in with the new password passed. The expanded rerun passed with D-pad key selection and left-stick cursor activation. The fixture checks 95 printable ASCII characters across the layouts, mixed entry, Backspace, B, Done, focus return and reconnect with A held. Chrome exposed bullets in the accessibility tree for password edits. The draft is cleared on close. The keyboard has no storage, logging or network calls. Existing form validation, CSRF and ownership tests passed. See [controller checks](/research/controllers#account-text-entry) for the test procedure and hardware gaps.

**Extreme (EX1–EX3).** Run `node game-app/frontend/scripts/extreme-check.mjs` from the repository root. An optional file URL selects a saved simulation with its matching rules. Both versions used the existing linear congruential generator, seeds 1–100, centered starts and 1/60 s ticks. The original single-car pattern is recorded above. Revised Extreme inserts two cars in different lanes 7 m apart, with at least 30 m between groups, alternating openings and group speeds of 18–30 m/s. The first pair starts 65 and 72 m ahead. Later pairs start at least 113 m away and must fit together inside the 156 m horizon. Each attempt inserts both or waits. The cap is 11 vehicles.

| Matched Extreme checks | Baseline | Revised |
| --- | ---: | ---: |
| Full throttle, centered, finishes | 0/100 | 0/100 |
| Full throttle, start steering at 31 m, finishes | 100/100 | 0/100 |
| Delayed driver with brakes, finishes | 100/100 | 100/100 |
| Delayed runs with a catchable lead and braking room | 100/100 | 100/100 |
| Mean cars ahead within 105 m, delayed driver | 4.36 | 4.74 |
| Mean seconds braking, delayed driver | 20.22 | 20.46 |
| Minimum calculated time before braking at 180 km/h | 1.14 s | 1.52 s |

EX1 used the low-baseline rule because the centered driver already had zero finishes. The late steering policy waits too long to cross two lanes when the opening switches sides. All revised seeds had a successful route with a driver that waits one second after each car enters the 105 m observation range, estimates speed from movement, and brakes or takes a clear adjacent lane. An initial driver incorrectly trusted desired speeds while cars queued and finished only 25/100 on each version. Rerunning both with observed speeds resolved all delayed-driver failures. The reaction estimate subtracts 3.2 m collision depth and relative braking distance at 39 m/s². Actual visibility and human reaction still need playtesting. The simulation does not establish that every approach is recoverable. The minimum measured same-lane gap was 30 m. Light, Medium and Heavy retained identical preset values and SHA-256 hashes of every frame's vehicle list over 100 seeds each. Flask tests saved a new Extreme result and verified labels, legacy history and account isolation.

**Rendering (EX4).** Three 60-second Daytime samples per version in Mac Chrome, 1960 × 871 CSS pixels at DPR 1.5, each completed 3,600 simulation steps. A separate scene fixture used the same full-throttle steering target halfway between lanes to keep rendering for the entire minute. The existing collision widths permit this precise line. It is an artificial benchmark route and a limitation of the challenge. The benchmark excludes account and HUD work.

| Seed | Baseline p95 | Revised p95 | Baseline / revised peak draw calls |
| --- | ---: | ---: | ---: |
| 1 | 17.5 ms | 17.6 ms | 95 / 103 |
| 42 | 17.7 ms | 17.5 ms | 95 / 102 |
| 100 | 17.6 ms | 17.3 ms | 95 / 103 |

All six traces had a 16.7 ms median frame interval, 86 median draw calls and 10 peak vehicles. Each p95 stayed within the 10% target. The broader simulation reached 11 vehicles. Three physical Xbox runs remain open. Record braking, lane changes, readable openings, any surprise impact and the saved result.

**Regression checks.** 52 frontend tests and 69 Flask tests passed. The game production build passed with Vite's large-chunk warning. The VitePress build and `git diff --check` passed. In Chrome, Shift+Tab wrapped from 1 to Done, Tab returned to 1, Escape restored Username focus and Tab advanced to Password after direct entry. Autofill and screen-reader speech still need a manual check.

The [future roadmap](/planning/roadmap#future-roadmap) covers ideas outside these two improvements.

## Evidence and next steps

1. **Local checks.** Run frontend Vitest and the Vite production build from `game-app/frontend`, pytest from `game-app`, and the VitePress build at the root. The regression suite covers traffic spacing/density, collision and pause, timed completion, invalid scores, legacy migration, privacy, duplicate saves and account maintenance.
2. **Owner and peer playtests.** Compare the four settings at full speed on the same Mac. Test sustained steering, braking beside a truck, a deliberate impact, pause/resume, replay, and finding each difficulty in private history after signing back in. Check keyboard focus on the selector, 200% zoom, narrow layout and visible save errors. Record browser, viewport, pixel ratio, median/p95 frame time and draw calls from a warmed 60-second trace, especially on Heavy. Ask a classmate which change in traffic they actually noticed. Link the observation, decision, fix and retry. Earlier issue #2 is historical feedback.
3. **Future features.** See the [future roadmap](/planning/roadmap#future-roadmap) for Endless Survival and other ideas beyond the planned Review 4 improvements.
4. **Later work.** Test physical Xbox/PlayStation controllers with shared keyboard/controller commands and disconnect handling. Keep the local setup guide, tested revision, measurements and reviewer evidence together for handoff. [Setup guide](https://github.com/jasdeepn24/is218-highway-game-research/tree/main/game-app) · [Hardware procedure](/research/controllers)
