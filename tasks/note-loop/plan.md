# Plan: tap-to-jump and note-to-note loop (spec: docs/specs/note-loop.md)

Order is bottom-up so every slice is testable and the app keeps working: pure logic, engine, gestures, rendering, UI wiring, release.
Open questions of the spec are all answered "keep the recommendation".

## Slices

- **T1 Types + pure state machine.** `NoteLoopRange {startNoteId,endNoteId}` in `src/types/music.ts` (keep `MeasureLoopRange` only where the beat scheduler still needs it); `src/modules/practice-coach/noteLoop.ts` with a pure `noteLoopReducer` (states idle/armed/looping, events tap/hold/outsideTap/reset, needs the ordered solo note ids). One unit test per row of spec §3.2, order swap, single-note loop. Acceptance: tests green, no UI change.
- **T2 Evaluator.** `waitForMeEvaluator.ts`: slice active notes by note index between the two ids (replaces the measure filter for the Wait-for-Me path), `jumpToNote(noteId)` (sets index, clears hold, hint, re-attack state), wrap-around unchanged. Tests: mid-bar loop, wrap + `loopRestarted`, jump inside/outside, single note.
- **T3 Controller + App state.** `practiceController.ts`: `jumpToNote`, `setNoteLoop`, cursor seek by note id instead of measure; `App.tsx`: replace `loopRange` state with `noteLoop` reducer state, "practise hard bars" maps hard bars to a note loop (first solo note of first bar .. last of last bar) and selects Wait-for-Me; loop cleared on Stop, mode switch to Play-Along, piece change. Tests at controller level.
- **T4 Hit test + gesture hook.** `src/components/score/scoreHitTest.ts` (nearest tagged solo note within 28 px of a client point, tied continuation -> head, rests ignored) and `src/hooks/useNoteGestures.ts` (tap <400 ms and <10 px; hold 2000 ms fires without release; scroll/pointercancel cancels; progress callback from 300 ms; disabled flag; named constants). Fake-timer tests.
- **T5 ScoreViewport rendering.** New props `onNoteTap`, `onNoteHold`, `loopSpan`, `armedNoteId`; hold-progress ring, loop band + start/end markers and armed marker drawn in the SVG, rebuilt in `restoreAfterRender`; `user-select:none`, `-webkit-touch-callout:none`, `contextmenu` prevented, `touch-action: pan-x pan-y` on the score; `navigator.vibrate(30)` on hold. Tests: markers/band exist, survive an OSMD re-render, no duplicates.
- **T6 UI wiring + removal.** `PlayPage.tsx`: remove Loop button, `LoopSheet`, loop props; add armed banner (live region, "Loop start set. Tap the end note."); capture-phase `pointerdown` on `document` while armed cancels when outside the score viewport; gestures enabled only in Wait-for-Me; loop pass count display kept. Delete `src/components/TopBar.tsx`. Update tests that referenced the Loop button.
- **T7 Release 0.3.0.** package.json + chart versions (CI checks tag), docs mention (README / DEPLOY if loop is described), `scripts/check-sw.sh`, `npm run typecheck`, `npm run build`, `helm lint`. Headless Chrome touch verification (390x780 dpr 2, `Input.dispatchTouchEvent`): tap jump, 2 s hold arm, scroll, tap end, loop wraps via the simulate button, hold clears, outside tap cancels, Play-Along ignores gestures; screenshots read.

## Checkpoints
After T3 (engine works end to end through App), after T6 (feature complete), then independent review + simplification before any tag.

## Risks to watch
Hold vs scroll drift on touch, wrong neighbour in dense passages (see spec §6), `ScoreViewport` split files `scoreSvg.ts` / `scoreScroll.ts` must stay re-exported from `ScoreViewport.tsx`.
