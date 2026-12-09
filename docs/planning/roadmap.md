# Research roadmap

For the December 6 scope and current implementation status, see the [Review 4 specification](/planning/review-4). The material below records the earlier plan.

## Review 1 historical checkpoint

**IS218 Creative Project Review 1 was due November 12, 2026 at 2:30 PM Eastern.** The statuses below preserve the recorded checkpoint; pending items have not been independently rechecked in this documentation update.

## Review 1 rubric

| Criterion | Points |
| --- | ---: |
| Complete | 25 |
| Thoughtful | 25 |
| Checked | 25 |
| Understood | 25 |

## Review 1 checklist

| Step | Status | Evidence |
| --- | --- | --- |
| Create the VitePress site and preview it locally | Verified | The site loaded in the local browser preview. |
| Document the game concept, Three.js choice, and initial specification | Verified | See the [research overview](/research/overview), [decision log](/planning/decisions), and [game specification](/planning/specification). |
| Finish the five user stories | Documented | At Review 1, five labeled stories had positive and negative checks. The [specification](/planning/specification#five-user-stories) now records the approved acceptance criteria. |
| Push the site to GitHub | Verified | The documentation is in the [GitHub repository](https://github.com/jasdeepn24/is218-highway-game-research). |
| Publish with GitHub Pages | Verified | The [successful Actions run](https://github.com/jasdeepn24/is218-highway-game-research/actions/runs/43098761164) deployed the [research site](https://jasdeepn24.github.io/is218-highway-game-research/). |
| Verify the public site | Pending | Open the public URL and check the homepage, navigation, roadmap, and five user stories. |
| Get real peer feedback and record it in a GitHub issue | Pending | Ask a peer to review the public site and record their actual feedback and the page it concerns in an issue. |

See also the [career research site](https://jasdeepn24.github.io/is218-career-portfolio-research/).

## Current peer-review update

[Issue #2](https://github.com/jasdeepn24/is218-highway-game-research/issues/2), submitted by `dlg309`, requested a clearer first-playable checklist and links to experiment checks. It is closed as completed. [Commit `0ac642f`](https://github.com/jasdeepn24/is218-highway-game-research/commit/0ac642f0f1deaa0af8911d8f332b319fb6b4b71a) added the clarification; the [author’s follow-up](https://github.com/jasdeepn24/is218-highway-game-research/issues/2#issuecomment-6906149105) reports checking the published homepage, build and deployment. No reviewer retry is recorded in the issue comments. The Review 1 table above remains the original checkpoint, not the current issue status.

## Implementation milestones

| Milestone | Main tasks and dependencies | Evidence |
|---|---|---|
| Stage 1 — Backend | Registration, authentication, database, run validation and security tests | Actual pytest results and source revision |
| Stage 2 — Gameplay | Three.js scene, input, simulation, traffic, collision, scoring and replay | Gameplay tests and browser demonstration |
| Stage 3 — Integration | Connect gameplay to authenticated run API and persistence; implement private history and account maintenance | End-to-end journey and ownership tests |
| Stage 4 — Review and handoff | Peer feedback, fixes, regression tests, setup instructions, CI, final documentation | Issue, change, retest and passing checks |

### Mapping stages to course reviews

Professor Williams's clarification, supplied by the project owner on November 23, supersedes the earlier working-application requirement for Review 2.

| Checkpoint | Due | Deliverable |
| --- | --- | --- |
| Review 2 — Project plan/SPEC | November 26, 2026, 2:30 PM ET | Main workflow, five stories/criteria, technology rationale, data flow, testing/accessibility/mobile plan, privacy/cookies, usage measure and roadmap. A finished application is not required. |
| Review 3 — Integrated Build | November 30, 2026, 2:30 PM ET | [Integrated Build](/planning/integrated-build) documents the account-to-saved-run workflow, private results, account maintenance, and verification. |

Stages 1–3 support the Integrated Build. The [Review 3 evidence](/planning/integrated-build#verification) covers keyboard gameplay, private dashboard statistics, and account maintenance. Controller support and mobile controls remain future work.

Introduce relevant fast lint/test CI checks alongside Stages 1–3 as tools become configured; Stage 4 consolidates regression evidence and handoff rather than postponing all CI until then. Keyboard gameplay comes first; Xbox/PlayStation controller support remains planned and requires physical testing.

**Responsibilities:** I define requirements, choose the design, review AI-generated code, verify the application, and maintain the project record. Codex assists with implementation and tests. A real classmate provides independent feedback. AI does not replace the reviewer.

These are approved milestones, not completion claims. Stage 1 has a local implementation and a verified backend test run, with source recorded in [Stage 1 commit `c9f6f44`](https://github.com/jasdeepn24/is218-highway-game-research/commit/c9f6f441150b3898225129a12622f5a4a2824f1b). See the [verification record](/planning/experiments#stage-1-verification). Stage 2 and minimum gameplay integration have local verification and were merged in PR #4; see the [Stage 3 record](/planning/experiments#stage-3-verification) and [GitHub status](/planning/experiments#current-github-status). Review 3 records the [input-pattern comparison](/planning/experiments#e10). Stage 4 and physical controller checks remain open.

## Open details

Exact Xbox and PlayStation controller models for hardware testing are still unknown. Any additional submission instructions beyond the details recorded here still need to be checked against the course assignment.

## Review 2 peer SPEC feedback and revisions

**Pending: no Review 2 SPEC feedback has been received or recorded.** The earlier issue #2 above is historical feedback, not a new Review 2 review.

Ask a classmate whether the main workflow, scope, technology choices and acceptance criteria are understandable. After actual feedback arrives, record:

| Date / reviewer / issue link | Actual feedback and affected section | Revision or reason for no change | Recheck / reviewer follow-up |
| --- | --- | --- | --- |
| Pending | Awaiting real SPEC feedback | No feedback-driven revision yet | Not performed |

The November 23 documentation revision reflects Professor Williams's checkpoint clarification and the owner's approved changes; it is not peer-testing evidence.

## Review 4 follow-up

Both local improvements await hardware verification under [issue #7](https://github.com/jasdeepn24/is218-highway-game/issues/7). The first step is the [Xbox on-screen keyboard](/planning/review-4#xbox-on-screen-keyboard). The second step is [Extreme traffic tuning](/planning/review-4#improved-extreme-traffic), starting with a recorded baseline. Each step has its own acceptance checks and evidence.

## Post-Review 4 mobile gameplay

[Issue #9](https://github.com/jasdeepn24/is218-highway-game/issues/9) tracks touchscreen driving for the deployed 60-Second Challenge. The [mobile controls specification](/planning/mobile-touch-controls) compares steering options and specifies four hold-to-drive buttons with multitouch in portrait and landscape.

| Step | Completion evidence |
| --- | --- |
| Review the design and acceptance criteria | Specification and roadmap approved on December 8, 2026 (Eastern) |
| Implement and run regression checks | Passing touch input, gameplay, and existing account and save checks |
| Play on a physical phone | Device and browser details, both orientations, interruption checks, and a result in My Results |
| Review and release | Reviewed changes and a hosted smoke test after an authorized deployment |

## Future roadmap {#future-roadmap}

- **Driving feedback and rewards.** Near misses, multipliers, speed boosts, and coins.
- **Scenery and customization.** City scenery, additional cars, and garages.
- **Endless Survival.** Evaluate renewable run tickets, score storage bounds, pause/session expiry and network recovery. Include a longer-than-five-minute check for vehicle bounds, pause and save/retry.

These ideas are separate from the two-item Review 4 follow-up and need their own planning before implementation.
