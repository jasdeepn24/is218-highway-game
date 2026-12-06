# Keyboard and Bluetooth controllers on Mac

## Review 4 Xbox One S integration

The game polls the native Gamepad API once per animation frame. It accepts the first connected device reporting a standard mapping with the required axes and buttons, and keeps that controller while it remains available. An unsupported layout or unavailable API leaves the keyboard usable. Chrome on the owner’s Mac is the physical test target. The mapping below was verified against the browser standard and exercised with simulated devices. [W3C Standard Gamepad layout](https://www.w3.org/TR/gamepad/#remapping)

| Xbox control | Browser input | In Highway Racing |
| --- | --- | --- |
| Left stick X | Axis 0 | Steer proportionally. The center 14% on either side is neutral. Remaining travel scales to full lock. |
| Left stick in menus | Axes 0 and 1 | Move a cursor inside the browser viewport. Hover outlines its target without moving keyboard focus. |
| Right stick vertically | Axis 3 | Scroll the page or scrollable menu in either direction, including over plain text. |
| RT / LT | Buttons 7 / 6, analog value | Accelerate / brake. The first 2% filters trigger noise. Braking takes priority when both are pressed. |
| Menu | Button 9 | Pause or resume a run. |
| A | Button 0 | Activate the target under the virtual cursor, or the focused control after D-pad navigation. A on a selector opens its options. |
| B | Button 1 | Dismiss the top dialog, resume from pause, or return to the previous app page. During driving B has no action. |
| D-pad up / down | Buttons 12 / 13 | Move focus through visible menu items, including Cancel and Confirm. |
| D-pad left / right | Buttons 14 / 15 | Change the focused selector, or move between buttons such as Cancel and Confirm. |

Both devices supply steering, accelerator and brake values to one fixed-step simulation. Full keyboard input retains the original rates. A directional key takes priority over the stick, and each pedal uses the stronger input. Selections, account tickets and score payloads use the existing paths.

### Pair and check in Chrome

1. Power on the Bluetooth-capable Xbox controller. Hold the pairing button until its Xbox light flashes. In macOS System Settings → Bluetooth, connect **Xbox Wireless Controller**. [Apple pairing guide](https://support.apple.com/en-us/111101)
2. Restart the local Flask process after updating the templates, then open the homepage in foreground Chrome. The controller status appears below the account navigation. Tap and release X if Chrome needs a button press. Play Now should show a focus outline. Hold A as the game opens, then release. The new page should stay on Traffic until you choose Start Driving. If signed out, use the D-pad to move between credential fields, type with the keyboard, press A on Sign in, then select Play Game on the dashboard.
3. On Traffic, tap left/right through Light, Medium, Heavy and Extreme. From default Medium, two right taps select Extreme. Tap down to Environment and choose Sunset. Tap down to Car Color and choose Blue. Press A to open the color dialog. Check that Blue has a checkmark. Highlight White, press B and verify Blue stays selected. Open it again and press A to confirm a new choice. Tap down to Start Driving and press A.
4. Press Menu, then down to Restart Run and A to open its dialog. Cancel starts focused. Move right to Confirm, press B and check that the timer stays paused. Open Restart again and confirm with A. Test Resume Driving as well. Repeat with Exit to Dashboard, first canceling, then confirming. The results total should stay the same after abandonment.
5. Choose Play Game and finish a 60-second run or crash. Wait for the saved-score message. Use Drive Again to verify the selected traffic, environment and color carry into replay in the same game page. After finishing, select My Results with down and A. Check the score and traffic under Recent results. The separate Dashboard link opens the top of the same page.
6. Disconnect while driving with RT held. Reconnect and release the triggers and stick. Check that the timer stays paused until you press Resume. Repeat with a tab switch and a controller connected after page load. Test browsing Account Settings and switching back to keyboard typing.

### December 5 console menu verification

Both menu sticks have a 20% dead zone. Movement scales with stick deflection and elapsed frame time. The left stick moves the in-page cursor up to 950 CSS pixels per second on each axis. Right-stick Y scrolls up to 780 pixels per second. Switching menus requires centered sticks before motion resumes. The D-pad switches back to focus navigation. Mouse movement or keyboard input clears the virtual cursor.

Traffic, Environment and Car Color retain their native selects for mouse and keyboard. Controller A opens a named dialog built from the available options. A checkmark identifies the current value and an outline identifies focus. B cancels and restores selector focus. Back navigation uses a per-tab list of known same-origin GET routes, with home as the fallback. Authentication and sign-out still use the existing forms.

**Automated.** The complete suites passed with 51 frontend and 69 Flask tests. Five new cases cover cursor limits, drift, targeting, blank-space activation, right-stick scrolling, safe return routes, and all three pickers. Existing tests cover button edges, disconnect/reconnect, pause, restart, exit, keyboard input and saves.

**Chrome walkthrough.** Simulated axes and buttons drove the production game and real Flask routes on a temporary database. The homepage was extended vertically to check both scroll limits. Cursor+A on a heading kept the page open, and cursor+A on Play Now entered setup. The run used Extreme, Sunset and Red. Checks included picker cancellation and focus restoration, disabling the cursor while driving, disconnect pause, reconnect with Menu held, canceling Exit, confirming Restart, saving through the real API, opening My Results, and B from Account Settings to the dashboard. A mouse click opened Account Settings; typing in Display name and pressing Tab moved focus to Save display name.

**Physical follow-up.** The owner confirmed driving worked well before this menu pass. Pair the Xbox One S and check fine targeting, hands-off drift, scroll speed, B behavior, and reconnect timing in foreground Chrome. Repeat the pointer check inside a picker and compare it with D-pad selection. Bluetooth feel remains unverified for this revision.

### December 4 test evidence

**Physical Xbox One S, Bluetooth, Chrome on Mac.** The owner verified steering, RT/LT, pause/resume and restart before this update. Play Now still required a mouse. The three setup selectors, pause options, Exit and the route to My Results were unreliable or unreachable. The revised menus still need the owner’s hardware retest.

**Cause and changes.** The previous automated menu test supplied one selector and one button. The lifecycle controller mock exposed only the primary action. Neither exercised a Flask document. The Flask base template now loads a small controller module on every page. The game and account pages share the same button-edge reader and focus navigation. A new document samples the connected controller before accepting an edge. Setup starts on Traffic, pause starts on Resume Driving and confirmation starts on Cancel. If focus is missing, an input first establishes focus. A on a selector keeps it there. The native controls still handle clicks, form submission, CSRF and keyboard input.

**Automated checks.** 44 frontend tests and 68 Flask tests passed. Both production builds passed with the existing Vite chunk-size warning. Tests cover held input, reconnects, protected routes, account form rendering, menu focus, saves, and keyboard controls.

**Chrome DOM checks with simulated Xbox input.** Freshly rendered Flask pages and the production game ran in a disposable browser fixture. The test used standard button samples, fixture page links and mocked API replies, including one shortened timed ticket. It exercised Play Now, each selector, pause, cancel, restart, resume, replay, My Results, Play Game, held A on reentry and confirmed exit to the dashboard. A separate check followed the running app’s real Play Now and My Results links and changed the native selectors. The browser checks did not write a result to the owner’s account.

### Account text entry {#account-text-entry}

The owner's physical playtest identified a gap between navigating account pages with the Xbox One S and entering text. The login, registration and account settings pages now share a native modal. Focus a field with the D-pad or point at it with the left stick and press A. Move through the rows with the D-pad or use the cursor. A selects a key. Shift toggles case, Symbols switches layouts, and Backspace removes the last character. Done applies the draft to the field. B, Cancel or Escape discards it. Choose the form button separately to submit. Mouse and physical keyboard users can still edit the original inputs, including non-ASCII characters.

**Automated Chrome check.** From `game-app`, run `PYTHONPATH=. .venv/bin/python tests/browser/keyboard-server.py` and open `http://127.0.0.1:5197/register` in a fresh foreground tab. The fixture uses dummy credentials and a temporary database. Restart it for each fresh test. It supplies simulated controller samples and focuses the designated form fields and submit buttons. Check for “PASS · keyboard journey” on the dashboard after password rotation. Chrome showed a masked edit in the accessibility tree. Flask checks cover validation, CSRF and session invalidation.

**Physical follow-up.** Register a disposable user with an underscore and a mixed-case password of at least 12 characters including a symbol and digit. Try both navigation methods, cancel an edit and reconnect with A held. Confirm the field stays unchanged until Done. Sign in, edit the display name, change the password and sign in again. Verify autofill and screen-reader behavior on the intended Mac setup. Then drive three Extreme runs and check the result label.  Check controller-only entry and ordinary keyboard/mouse operation separately. Record Mac and Chrome versions, input method, focus restoration, and disconnect behavior with dummy credentials. See the [keyboard specification and acceptance checks](/planning/review-4#xbox-on-screen-keyboard).

## Historical research plan (Reviews 1–3)

The sections below record the proposal and test matrix before controller implementation.

## Two separate connections

Pair the controller in macOS Bluetooth settings. The browser then reads exposed axes and buttons through the **Gamepad API**. The game does not need to implement Bluetooth pairing or use Web Bluetooth to read a conventional game controller.

Apple documents support for [Bluetooth-capable Xbox models](https://support.apple.com/en-us/111101) and [PlayStation wireless controllers](https://support.apple.com/en-am/111100). Exact model, firmware, macOS, and browser version still matter. “Connected to Mac” alone does not establish that every input works in Chrome or Safari. Older Xbox controllers without Bluetooth are outside this Bluetooth requirement.

[MDN's Gamepad guide](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API) describes connection events and polling gamepads. Use HTTPS when deployed; localhost is suitable for local development. A controller may only appear after the user presses a button while the page is active. Check actual behavior rather than relying only on a connection event.

## Proposed common action mapping

| Action | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- |
| Steer | A/D or left/right arrows | Left stick horizontal | Left stick horizontal |
| Accelerate | W or up arrow | RT | R2 |
| Brake | S or down arrow | LT | L2 |
| Pause/resume | Escape | Menu | Options |
| Confirm/restart after run | Enter | A | Cross |

These are our proposed controls, not a guarantee of raw device indexes. Check `Gamepad.mapping`: [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad/mapping) distinguishes standard mappings from unmapped devices. Use standard mapping only when reported, and provide calibration/remapping or a clear unsupported-layout message otherwise. Do not infer layout solely from a controller name.

## Input behavior to design

Route both devices into the same steer/throttle/brake/pause actions. Apply an adjustable stick dead zone; 0.12 is a starting hypothesis, not a measured ideal. Clamp and normalize values, then tune steering sensitivity. Analog triggers should allow partial throttle and braking. Digital keyboard input needs its own smoothing so it remains usable.

Poll fresh state during the animation loop. Handle button edges so holding Pause does not toggle every frame. On disconnect, lost focus, or hidden tab, clear held input and pause; require an explicit resume. Prevent browser scrolling only while gameplay has focus, and never capture keys in account text fields. Rumble is optional and must not be required for basic play.

## Test matrix: not run

| Device | Chrome on Mac | Safari on Mac | Required observations |
| --- | --- | --- | --- |
| Bluetooth Xbox controller; exact model to record | Not run | Not run | Pairing, detection, stick center, both triggers, buttons |
| Bluetooth PlayStation controller; exact model to record | Not run | Not run | Same checks; verify mapping rather than copying Xbox assumptions |
| Keyboard only | Not run | Not run | Complete run, pause, replay, no trapped focus |

For each controller: test connection before and after page load, two reconnects, tab switching, simultaneous triggers, held buttons, and keyboard fallback. AI can draft the adapter and synthetic input tests, but a physical controller is necessary to establish Bluetooth compatibility and input feel. See E08 in the [backlog](/planning/experiments).
