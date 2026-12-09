# Mobile gameplay: touchscreen driving controls

[Issue #9](https://github.com/jasdeepn24/is218-highway-game/issues/9) · Post-Review 4 · Specification and roadmap approved by Jasdeep Nagra on December 8, 2026 (Eastern), before implementation

Highway Racing is deployed on alwaysdata. The project owner confirmed hosted gameplay, Xbox controller support, and saved results. A player using only a phone screen can reach the game but cannot drive. This update covers the existing 60-Second Challenge. Rewards, garages, score multipliers, sound effects, and other game modes remain future work.

## Current implementation

- `game-app/frontend/src/input.js` reads held keyboard controls and emits acceleration, braking, and a signed steering value. It also samples a steering tap that lands between simulation ticks. The Xbox adapter combines this input with analog triggers and stick steering.
- `main.js` samples the inputs on each 60 Hz simulation step. `game.js` already smooths steering, gives braking priority over acceleration, and applies coasting when both pedals are released. The existing pause and interruption handlers clear input, including when the page loses focus, is hidden, or is left.
- The gameplay page uses a fixed canvas, top HUD and Pause button, center setup/results panel, and bottom keyboard/Xbox instructions. There are narrow-width and short-height CSS rules. The bottom of the gameplay view needs room for thumb controls in both orientations.
- Vitest covers keyboard, gamepad, pause/restart/exit, game rules, and result API behavior. Flask's pytest suite covers accounts and saved results. The existing Chromium keyboard journey provides an example of running a browser check against the Flask-served app.

## Steering options

| Option | How it plays | Implementation and compatibility |
| --- | --- | --- |
| Left and Right buttons | Fixed targets are easy to find by feel. Holding gives full steering, and short taps allow small corrections. | Lowest effort. Sends the same values as keyboard steering and reuses the current smoothing. |
| Virtual joystick | A horizontal drag gives finer analog steering. It takes more room and the player has to keep a thumb on the stick. | Fits the Xbox stick range. Adds drag tracking, a dead zone, recentering, and more layout and gesture testing. |
| Tilt steering | Frees a thumb, but depends on grip, phone angle, and how the player is holding the screen. | Needs sensor access, permission handling where required, calibration, and portrait/landscape mapping. Availability varies by browser. [MDN device orientation guide](https://developer.mozilla.org/en-US/docs/Web/API/Device_orientation_events/Detecting_device_orientation) |

**Recommendation:** Put Left and Right at the lower left and Brake and Accelerate at the lower right. Holding a direction uses the existing continuous steering, so a button press does not move the car an entire lane. Show a short instruction during setup on touch-capable layouts: “Hold Accelerate or Brake while steering.”

## Requirements and acceptance criteria

| ID | Requirement and expected behavior |
| --- | --- |
| T1 | A touchscreen player can start, drive, pause, and resume without a physical controller. Show driving buttons only during active gameplay on touch-capable devices, including a device that also has a mouse or controller. Keep standard mouse and keyboard access to menus. |
| T2 | Holding Accelerate raises speed and holding Brake slows the car using the existing full-strength inputs. Releasing both allows coasting. Left and Right steer continuously while held. A quick steering press and normal release between ticks is sampled once, like a keyboard tap. Cancellation clears any queued steering tap. |
| T3 | Track touches by pointer ID. Holding either pedal and either steering direction works simultaneously. Releasing one finger leaves the others active. If two fingers hold the same control, it stays active until both release. Opposite touch steering directions cancel each other until one is released. Brake takes precedence when both pedals are held. |
| T4 | A finger that moves off its starting button stays assigned to that button until release or cancellation. Pointer release, cancellation, or lost capture clears the affected hold and its active styling. Pause, backgrounding, focus loss, page exit, end of run, restart, and an orientation change clear every touch hold and queued tap. Resume or return requires a fresh press. |
| T5 | At representative narrow portrait and short landscape sizes (320 × 568 and 568 × 320 CSS pixels), the four buttons each have at least a 44 × 44 CSS pixel hit area, readable labels, visible pressed feedback, and room between targets. Respect device safe-area insets. Keep the roadway, HUD, Pause button, and menus usable without horizontal overflow. Keep normal browser gestures outside the driving buttons. |
| T6 | Keyboard and Xbox inputs still work independently, including in the presence of touch controls. Keep the current keyboard-before-Xbox steering order and let nonzero touch steering take precedence during a touch hold or sampled tap. Combine pedals using the stronger input. Preserve mouse and Xbox menu navigation, account flows, saving and retrying results, and access to existing My Results entries. |

### Approved controller preference

On touch-capable devices, the setup and pause menus offer **Hide touch controls** and **Show touch controls**. Touch controls start enabled on each visit to the gameplay page. Hiding them clears held touches immediately and keeps the overlay hidden through resume, replay, and restart on that page. Connecting a controller leaves the player's choice intact.

## Implementation plan

1. Add four labeled buttons to the gameplay page and style the two thumb groups for portrait and landscape. Use touch capability and gameplay state to control visibility. Keep the Pause button within reach and replace the bottom keyboard/Xbox instructions during active touch gameplay so they do not compete for space.
2. Add a small frontend touch adapter that tracks active pointers and exposes input and clear methods. Use Pointer Events and pointer capture on each button to handle releases outside its bounds. Limit `touch-action: none` to the driving buttons. Clear pointer IDs and pending taps on interruption. [MDN Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events) · [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)
3. Merge touch into the current fixed-step input sample and reuse the pause and interruption handlers. Clear touch on run end and orientation change. Keep the simulation, traffic, scoring, run API, Flask account routes, and database schema as they are.
4. Run automated checks, then test on physical hardware. Record the results on Issue #9 for review before merge or deployment.

## Verification before release

**Automated checks**

- Add Vitest coverage for press and release of all four controls, short steering taps, simultaneous independent holds, multiple pointers on one control, opposing directions, braking priority, and coexistence with keyboard and analog Xbox inputs.
- Test release outside the target, pointer cancellation, lost capture, and clearing with a tap pending. Extend gameplay integration checks for pause and resume with fingers held, blur or a hidden page, page exit, rotation, run end, and restart. Verify that clearing requires a new press.
- Use a browser check with touch emulation against the local Flask-served game to exercise both viewport sizes, check target dimensions and HUD overlap, and submit a run from a test account. Check for one result in My Results and verify that the gameplay overlay stays hidden on desktop with a mouse.
- Run `npm test` and `npm run build` in `game-app/frontend`, plus the existing Flask pytest suite. Check the existing keyboard and Xbox pause/menu flows and run the docs build.

**Physical phone checks**

- Use at least one physical phone in its normal browser without a controller connected. Start with iPhone Safari, then repeat on Android Chrome if a device is available. Record the device, OS and browser versions, test revision, and which checks passed in each orientation. Mark unavailable devices as untested.
- On a local or staging build with a test account, drive with two thumbs in portrait and landscape. Steer while accelerating and while braking. Lift one finger at a time, release outside a button, and watch for stuck input or accidental scrolling, zoom, or text selection.
- Pause and resume while holding a control, switch away from the browser and return, rotate mid-run, and confirm restart/exit. Verify that driving resumes only on a fresh touch. Finish a run and confirm that it appears once in My Results. Sign out and back in to verify that the result persists.
- Recheck driving and menu actions with a physical Xbox controller, and run a short desktop keyboard/mouse check through start, drive, pause, and results. Record any issue with its device, orientation, and reproduction steps.

### Physical-device report

On December 9, 2026 (Eastern), Jasdeep Nagra reported that the updated game's mobile functionality looked good when he tried it on his physical iPhone. This is an overall report. The iPhone model, OS and browser versions, individual checks, and any testing on other devices were unconfirmed. Jasdeep then requested more space above the touch-controls toggle and a secondary button style.
