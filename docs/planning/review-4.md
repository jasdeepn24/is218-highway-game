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

## Extreme traffic playtest build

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

## Evidence and next steps

1. **Local checks.** Run frontend Vitest and the Vite production build from `game-app/frontend`, pytest from `game-app`, and the VitePress build at the root. The regression suite covers traffic spacing/density, collision and pause, timed completion, invalid scores, legacy migration, privacy, duplicate saves and account maintenance.
2. **Owner and peer playtests.** Compare the four settings at full speed on the same Mac. Test sustained steering, braking beside a truck, a deliberate impact, pause/resume, replay, and finding each difficulty in private history after signing back in. Check keyboard focus on the selector, 200% zoom, narrow layout and visible save errors. Record browser, viewport, pixel ratio, median/p95 frame time and draw calls from a warmed 60-second trace, especially on Heavy. Ask a classmate which change in traffic they actually noticed. Link the observation, decision, fix and retry. Earlier issue #2 is historical feedback.
3. **Next feature after stability: Endless Survival.** Reuse the shared preset catalog and simulation. Count active time upward, save once on collision and let pause suspend the run. Before enabling Survival, define a renewable server ticket, longer score storage bounds, pause/session expiry and recovery on network failure. Test a run longer than five minutes, bounded vehicle count and save/retry. Survival is pending.
4. **Later work.** Test physical Xbox/PlayStation controllers with shared keyboard/controller commands and disconnect handling. Keep the local setup guide, tested revision, measurements and reviewer evidence together for handoff. [Setup guide](https://github.com/jasdeepn24/is218-highway-game-research/tree/main/game-app) · [Hardware procedure](/research/controllers)
