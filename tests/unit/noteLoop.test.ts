import { describe, it, expect } from 'vitest';
import type { NoteLoopRange } from '../../src/types/music';
import {
  noteLoopReducer,
  createNoteLoopReducer,
  isNoteInLoop,
  INITIAL_NOTE_LOOP_STATE,
  type NoteLoopState,
} from '../../src/modules/practice-coach/noteLoop';

describe('noteLoop pure state machine', () => {
  const soloNoteIds = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'] as const;

  it('starts in INITIAL_NOTE_LOOP_STATE (idle, no range, no armedNoteId, no cursorJump)', () => {
    expect(INITIAL_NOTE_LOOP_STATE).toEqual({
      status: 'idle',
      range: null,
      armedNoteId: null,
      cursorJumpNoteId: null,
    });
  });

  describe('idle state', () => {
    it('tap on a note moves the cursor to that note and stays idle', () => {
      const state = noteLoopReducer(
        INITIAL_NOTE_LOOP_STATE,
        { type: 'tap', noteId: 'n3' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'idle',
        range: null,
        armedNoteId: null,
        cursorJumpNoteId: 'n3',
      });
    });

    it('hold on a note transitions to armed with armedNoteId set', () => {
      const state = noteLoopReducer(
        INITIAL_NOTE_LOOP_STATE,
        { type: 'hold', noteId: 'n2' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'armed',
        range: null,
        armedNoteId: 'n2',
        cursorJumpNoteId: null,
      });
    });

    it('outsideTap in idle is a no-op', () => {
      const state = noteLoopReducer(
        INITIAL_NOTE_LOOP_STATE,
        { type: 'outsideTap' },
        soloNoteIds,
      );
      expect(state).toEqual(INITIAL_NOTE_LOOP_STATE);
    });

    it('emptyScoreTap in idle is a no-op', () => {
      const state = noteLoopReducer(
        INITIAL_NOTE_LOOP_STATE,
        { type: 'emptyScoreTap' },
        soloNoteIds,
      );
      expect(state).toEqual(INITIAL_NOTE_LOOP_STATE);
    });
  });

  describe('armed state', () => {
    const armedState: NoteLoopState = {
      status: 'armed',
      range: null,
      armedNoteId: 'n2',
      cursorJumpNoteId: null,
    };

    it('tap on a later note sets loop in score order and jumps cursor to loop start', () => {
      const state = noteLoopReducer(
        armedState,
        { type: 'tap', noteId: 'n5' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'looping',
        range: { startNoteId: 'n2', endNoteId: 'n5' },
        armedNoteId: null,
        cursorJumpNoteId: 'n2',
      });
    });

    it('tap on an earlier note swaps start/end into score order and jumps to earlier note', () => {
      const armedAtN4: NoteLoopState = {
        status: 'armed',
        range: null,
        armedNoteId: 'n4',
        cursorJumpNoteId: null,
      };
      const state = noteLoopReducer(
        armedAtN4,
        { type: 'tap', noteId: 'n2' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'looping',
        range: { startNoteId: 'n2', endNoteId: 'n4' },
        armedNoteId: null,
        cursorJumpNoteId: 'n2',
      });
    });

    it('tap on the same note creates a single-note loop and jumps to it', () => {
      const state = noteLoopReducer(
        armedState,
        { type: 'tap', noteId: 'n2' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'looping',
        range: { startNoteId: 'n2', endNoteId: 'n2' },
        armedNoteId: null,
        cursorJumpNoteId: 'n2',
      });
    });

    it('tap on empty score is ignored (remains armed with same armedNoteId)', () => {
      const state = noteLoopReducer(
        armedState,
        { type: 'emptyScoreTap' },
        soloNoteIds,
      );
      expect(state).toEqual(armedState);
    });

    it('tap on an unknown note id is ignored (remains armed)', () => {
      const state = noteLoopReducer(
        armedState,
        { type: 'tap', noteId: 'unknown_note' },
        soloNoteIds,
      );
      expect(state).toEqual(armedState);
    });

    it('hold on another note moves the start marker to that note (still armed)', () => {
      const state = noteLoopReducer(
        armedState,
        { type: 'hold', noteId: 'n4' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'armed',
        range: null,
        armedNoteId: 'n4',
        cursorJumpNoteId: null,
      });
    });

    it('tap outside the score cancels armed back to idle', () => {
      const state = noteLoopReducer(
        armedState,
        { type: 'outsideTap' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'idle',
        range: null,
        armedNoteId: null,
        cursorJumpNoteId: null,
      });
    });
  });

  describe('looping state', () => {
    const loopingState: NoteLoopState = {
      status: 'looping',
      range: { startNoteId: 'n2', endNoteId: 'n4' },
      armedNoteId: null,
      cursorJumpNoteId: null,
    };

    it('hold on any note clears loop to idle and jumps cursor to held note', () => {
      const state = noteLoopReducer(
        loopingState,
        { type: 'hold', noteId: 'n3' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'idle',
        range: null,
        armedNoteId: null,
        cursorJumpNoteId: 'n3',
      });
    });

    it('tap on a note inside the loop keeps the loop and moves cursor to tapped note', () => {
      const state = noteLoopReducer(
        loopingState,
        { type: 'tap', noteId: 'n3' },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'looping',
        range: { startNoteId: 'n2', endNoteId: 'n4' },
        armedNoteId: null,
        cursorJumpNoteId: 'n3',
      });
    });

    it('tap on loop boundary note (start or end) is inside the loop', () => {
      const stateStart = noteLoopReducer(
        loopingState,
        { type: 'tap', noteId: 'n2' },
        soloNoteIds,
      );
      expect(stateStart.status).toBe('looping');
      expect(stateStart.cursorJumpNoteId).toBe('n2');

      const stateEnd = noteLoopReducer(
        loopingState,
        { type: 'tap', noteId: 'n4' },
        soloNoteIds,
      );
      expect(stateEnd.status).toBe('looping');
      expect(stateEnd.cursorJumpNoteId).toBe('n4');
    });

    it('tap on a note outside the loop clears loop to idle and jumps cursor there', () => {
      const stateBefore = noteLoopReducer(
        loopingState,
        { type: 'tap', noteId: 'n1' },
        soloNoteIds,
      );
      expect(stateBefore).toEqual({
        status: 'idle',
        range: null,
        armedNoteId: null,
        cursorJumpNoteId: 'n1',
      });

      const stateAfter = noteLoopReducer(
        loopingState,
        { type: 'tap', noteId: 'n5' },
        soloNoteIds,
      );
      expect(stateAfter).toEqual({
        status: 'idle',
        range: null,
        armedNoteId: null,
        cursorJumpNoteId: 'n5',
      });
    });

    it('outsideTap in looping state is a no-op (loop stays)', () => {
      const state = noteLoopReducer(
        loopingState,
        { type: 'outsideTap' },
        soloNoteIds,
      );
      expect(state).toEqual(loopingState);
    });
  });

  describe('reset and setLoop events', () => {
    it('reset from armed returns to idle', () => {
      const armedState: NoteLoopState = {
        status: 'armed',
        range: null,
        armedNoteId: 'n2',
        cursorJumpNoteId: null,
      };
      expect(noteLoopReducer(armedState, { type: 'reset' }, soloNoteIds)).toEqual(
        INITIAL_NOTE_LOOP_STATE,
      );
    });

    it('reset from looping returns to idle', () => {
      const loopingState: NoteLoopState = {
        status: 'looping',
        range: { startNoteId: 'n2', endNoteId: 'n4' },
        armedNoteId: null,
        cursorJumpNoteId: null,
      };
      expect(noteLoopReducer(loopingState, { type: 'reset' }, soloNoteIds)).toEqual(
        INITIAL_NOTE_LOOP_STATE,
      );
    });

    it('setLoop transitions directly to looping and sets cursorJump to start', () => {
      const state = noteLoopReducer(
        INITIAL_NOTE_LOOP_STATE,
        { type: 'setLoop', range: { startNoteId: 'n5', endNoteId: 'n2' } },
        soloNoteIds,
      );
      expect(state).toEqual({
        status: 'looping',
        range: { startNoteId: 'n2', endNoteId: 'n5' },
        armedNoteId: null,
        cursorJumpNoteId: 'n2',
      });
    });
  });

  describe('isNoteInLoop helper', () => {
    const range: NoteLoopRange = { startNoteId: 'n2', endNoteId: 'n4' };

    it('returns true for notes within or on the loop boundary', () => {
      expect(isNoteInLoop('n2', range, soloNoteIds)).toBe(true);
      expect(isNoteInLoop('n3', range, soloNoteIds)).toBe(true);
      expect(isNoteInLoop('n4', range, soloNoteIds)).toBe(true);
    });

    it('returns false for notes outside the loop boundary', () => {
      expect(isNoteInLoop('n1', range, soloNoteIds)).toBe(false);
      expect(isNoteInLoop('n5', range, soloNoteIds)).toBe(false);
      expect(isNoteInLoop('n6', range, soloNoteIds)).toBe(false);
    });

    it('returns false for unknown note IDs', () => {
      expect(isNoteInLoop('nonexistent', range, soloNoteIds)).toBe(false);
    });

    it('handles inverted ranges defensively', () => {
      const inverted: NoteLoopRange = { startNoteId: 'n4', endNoteId: 'n2' };
      expect(isNoteInLoop('n3', inverted, soloNoteIds)).toBe(true);
      expect(isNoteInLoop('n1', inverted, soloNoteIds)).toBe(false);
    });
  });

  describe('createNoteLoopReducer', () => {
    it('creates a standard 2-argument reducer', () => {
      const reducer = createNoteLoopReducer(soloNoteIds);
      let state = reducer(INITIAL_NOTE_LOOP_STATE, { type: 'hold', noteId: 'n2' });
      expect(state.status).toBe('armed');
      state = reducer(state, { type: 'tap', noteId: 'n4' });
      expect(state.status).toBe('looping');
      expect(state.range).toEqual({ startNoteId: 'n2', endNoteId: 'n4' });
      expect(state.cursorJumpNoteId).toBe('n2');
    });
  });
});
