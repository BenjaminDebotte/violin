# Spec: tap-to-jump and note-to-note loop (Wait-for-Me)

Status: **draft for review**. Date: 2026-11-09. Target version: 0.3.0.

## 1. Objective

In Wait-for-Me ("practice mode") the player works on a hard passage by pointing at the score:

- **Tap a note**: practice resumes from that note.
- **Hold a note for 2 s**: that note becomes the loop start. The player can scroll the score, then **tap a second note** to set the loop end. The passage between the two notes repeats until stopped.
- **Hold any note for 2 s again**: the loop is cleared.

This **replaces** the bar-based Loop button and its sheet (they are not practical on a phone). The bar loop goes away; everything about looping is now note-based and gesture-driven.

Out of scope: Play-Along (no tap, no hold, no loop there), editing the loop by dragging handles, saving loops per piece, tempo ramping.

## 2. Decisions already taken (from the discussion)

| # | Decision |
|---|----------|
| D1 | Loop is note-to-note (can start or end mid-bar). |
| D2 | A tap snaps to the nearest solo note within a generous radius; no need to hit the notehead exactly. |
| D3 | A 2 s hold on **any** note clears an existing loop. |
| D4 | Feature exists only in Wait-for-Me. Play-Along ignores the gestures. |
| D5 | No cancel button. After the first hold ("armed"), a tap **outside the score** cancels. |
| D6 | The bar Loop button, `LoopSheet` and the dead `TopBar.tsx` loop UI are removed. |

## 3. Behaviour

### 3.1 Gesture recognition (on the score viewport, Wait-for-Me only)

A pointer interaction on the score is classified once:

- **Scroll**: finger moves more than 10 px before release or before 2 s: ignored by this feature (the browser scrolls). If it was a hold in progress, the hold is cancelled.
- **Tap**: released within 400 ms and moved less than 10 px.
- **Hold**: finger stays within 10 px for `LONG_PRESS_MS = 2000`. Between 300 ms and 2000 ms a progress ring fills around the target note; at 2000 ms the device vibrates briefly (`navigator.vibrate(30)` where available) and the action fires without waiting for release.
- A press that is neither (400 ms to 2 s then released) does nothing.

The press resolves to the **nearest solo note** (tied continuations resolve to their head note) within 28 CSS px of the pointer, measured against note centres; nothing within the radius means "no note". Rests and other instruments' notes are never targets.

The browser's own long-press (text selection, callout, context menu) is suppressed on the score (`user-select: none`, `-webkit-touch-callout: none`, `contextmenu` prevented).

### 3.2 State machine

States: `idle` (no loop), `armed` (start chosen, waiting for end), `looping`.

| State | Gesture | Result |
|-------|---------|--------|
| any | tap on a note | Practice cursor moves to that note (hint, hold progress and re-attack gate reset). If the session has not started, it sets where it will start. |
| `idle` | hold on a note | → `armed`; start marker on that note; short message "Loop start set. Tap the end note." |
| `armed` | tap on a note | End set. Loop = the two notes in score order (a single note is allowed: tapping the start note loops that note). → `looping`; cursor jumps to the loop start. |
| `armed` | tap on the score but not near a note | Ignored (still armed; the user may be aiming). |
| `armed` | hold on another note | Start marker moves to that note (still `armed`). |
| `armed` | tap **outside the score viewport** (header, panels, empty page area) | Cancel → `idle`. Also cancelled by Stop, mode switch, piece change. |
| `looping` | hold on any note | Loop cleared → `idle`; the cursor moves to the held note. |
| `looping` | tap on a note inside the loop | Cursor jumps there; loop stays. |
| `looping` | tap on a note outside the loop | Loop cleared and cursor jumps there (the player has left the passage). |
| any | switch to Play-Along, change piece, Stop | Loop and armed state cleared (not persisted across reloads). |

When the player completes the last note of the loop, the cursor wraps to the loop start and `loopCount` increments, exactly as the bar loop did.

### 3.3 Visual feedback

- `armed`: start note gets a distinct marker (ring in the rosin colour) and the message above, shown as a banner in the score card (not a modal).
- `looping`: a soft rosin band behind the staff from the start note to the end note (per system in page mode), with start and end bar-style markers. The play header shows the loop pass count as it does today.
- Hold in progress: ring fills around the target note.
- All of it is also exposed to assistive tech: the banner is a live region; markers are decorative.

### 3.4 Removed

- Loop button in `PlayPage.tsx`, `LoopSheet`, `openSheet === 'loop'` branches.
- `src/components/TopBar.tsx` (unused, contains an older loop UI).
- `loopRange`/`MeasureLoopRange` plumbing in `App.tsx` and in the PlayPage props, replaced by the note loop.
- The result card's "practise the hard bars" action keeps working: it now sets a note loop from the first solo note of the first hard bar to the last solo note of the last hard bar and switches to Wait-for-Me.

The beat scheduler's measure-loop API is **not** used by the UI any more and is left untouched (engines are not rewritten); it can be removed later.

## 4. Technical approach (small, additive engine change)

- `src/types/music.ts`: `interface NoteLoopRange { startNoteId: string; endNoteId: string }`; `PracticeSettings.loopRange` becomes `noteLoop: NoteLoopRange | null`.
- `waitForMeEvaluator.ts`: replace `_filterNotesByLoop` (by measure) with a slice by note index between the two ids; add `jumpToNote(noteId)` (sets `_currentIndex`, clears hold, hint and re-attack state). Wrap-around logic stays as is.
- `practiceController.ts`: `jumpToNote(id)` and `setNoteLoop(range | null)`; `_resetCursorToStart` seeks by note id instead of measure; the OSMD cursor already follows the `activeNoteId` prop through `syncOsmdCursor`.
- New hook `useNoteGestures` (pointer events, timers, thresholds as named constants, unit-testable with fake timers) and a thin `scoreHitTest.ts` (nearest tagged note to a point, uses the cached `bbox` centres already computed when tagging).
- `ScoreViewport` receives `onNoteTap(noteId)`, `onNoteHold(noteId)`, `loopSpan`, `armedNoteId` props; draws the band, markers and hold ring in the SVG (re-created in `restoreAfterRender` like the note-name labels).
- The state machine (3.2) lives in one pure reducer (`noteLoopReducer`) so every row of the table is a unit test.
- `App.tsx` outside-tap cancel: a single capture-phase `pointerdown` listener on `document` while `armed`, ignoring events inside the score viewport.
- Version bump 0.3.0 (user-visible: Loop button removed).

## 5. Testing strategy

- Reducer: one test per row of 3.2, plus ordering (end before start is swapped), single-note loop, cancel paths.
- Evaluator and controller: jump to note, loop slice mid-bar, wrap-around, `loopCount`, jump outside loop.
- Gesture hook (fake timers): tap, hold at 2000 ms vs release at 1999 ms, scroll cancels, movement tolerance, pointercancel, no activation in Play-Along.
- Hit test: nearest note inside radius, none outside, tied continuation resolves to head, rests ignored.
- Components: banner appears when armed, outside tap cancels, Loop button gone, band drawn and re-created after OSMD re-render.
- Headless Chrome with touch emulation (CDP `Input.dispatchTouchEvent`, 390x780, dpr 2): tap jump, 2 s hold arm, scroll, tap end, loop wraps in Wait-for-Me with the simulate button, hold clears; screenshots read. Real-phone check by the user (haptics, scroll vs hold conflicts).

## 6. Risks

- **Hold vs scroll on touch devices**: a still finger for 2 s is fine, but any drift cancels it. 10 px tolerance, and `touch-action: pan-x pan-y` so the browser keeps scrolling. Verify on iOS Safari and Android Chrome.
- **Precision on small notes**: nearest-note snapping at 28 px can pick a neighbour in dense passages. Mitigation: the tapped note is visibly highlighted and the cursor shows it immediately, so a mis-tap is obvious and cheap to redo.
- **2 s is long**: kept as a named constant so it can be tuned after trying it.
- **Removing the bar loop also removes looping in Play-Along** (D4 + D6). Accepted.

## 7. Open questions (recommended answer in bold)

1. Tap on a note **outside** an active loop clears the loop and jumps there. **Keep it** (alternative: ignore the tap).
2. Hold while `armed` on another note moves the start. **Keep it.**
3. "Practise hard bars" on the result card is kept and mapped to a note loop. **Keep it** (alternative: remove the action).
4. Tap-to-jump before a session has started sets the starting note. **Keep it.**
