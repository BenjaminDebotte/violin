import { describe, it, expect } from 'vitest';
import {
  noteLoopReducer,
  createNoteLoopReducer,
  isNoteInLoop,
  INITIAL_NOTE_LOOP_STATE,
  type NoteLoopEvent,
  type NoteLoopState,
} from '../../src/modules/practice-coach/noteLoop';

describe('noteLoopReducer (spec §3.2)', () => {
  const solo = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'] as const;
  const idle = INITIAL_NOTE_LOOP_STATE;
  const armed = (armedNoteId = 'n2'): NoteLoopState => ({
    status: 'armed',
    range: null,
    armedNoteId,
    cursorJumpNoteId: null,
  });
  const looping = (start = 'n2', end = 'n4'): NoteLoopState => ({
    status: 'looping',
    range: { startNoteId: start, endNoteId: end },
    armedNoteId: null,
    cursorJumpNoteId: null,
  });

  it.each<[string, NoteLoopState, NoteLoopEvent, NoteLoopState]>([
    ['idle: tap moves cursor and stays idle', idle, { type: 'tap', noteId: 'n3' }, { ...idle, cursorJumpNoteId: 'n3' }],
    ['idle: hold arms note', idle, { type: 'hold', noteId: 'n2' }, armed('n2')],
    ['idle: outsideTap is no-op', idle, { type: 'outsideTap' }, idle],
    ['idle: emptyScoreTap is no-op', idle, { type: 'emptyScoreTap' }, idle],
    ['armed: tap later note loops in score order and jumps to start', armed('n2'), { type: 'tap', noteId: 'n5' }, { ...looping('n2', 'n5'), cursorJumpNoteId: 'n2' }],
    ['armed: tap earlier note swaps into score order and jumps to start', armed('n4'), { type: 'tap', noteId: 'n2' }, { ...looping('n2', 'n4'), cursorJumpNoteId: 'n2' }],
    ['armed: tap same note creates single-note loop', armed('n2'), { type: 'tap', noteId: 'n2' }, { ...looping('n2', 'n2'), cursorJumpNoteId: 'n2' }],
    ['armed: emptyScoreTap is ignored', armed('n2'), { type: 'emptyScoreTap' }, armed('n2')],
    ['armed: unknown note tap is ignored', armed('n2'), { type: 'tap', noteId: 'unknown' }, armed('n2')],
    ['armed: hold another note moves start marker', armed('n2'), { type: 'hold', noteId: 'n4' }, armed('n4')],
    ['armed: outsideTap cancels to idle', armed('n2'), { type: 'outsideTap' }, idle],
    ['armed: reset returns to idle', armed('n2'), { type: 'reset' }, idle],
    ['looping: hold on any note clears loop and jumps cursor there', looping(), { type: 'hold', noteId: 'n3' }, { ...idle, cursorJumpNoteId: 'n3' }],
    ['looping: tap inside keeps loop and jumps cursor', looping(), { type: 'tap', noteId: 'n3' }, { ...looping(), cursorJumpNoteId: 'n3' }],
    ['looping: tap start boundary stays in loop', looping(), { type: 'tap', noteId: 'n2' }, { ...looping(), cursorJumpNoteId: 'n2' }],
    ['looping: tap end boundary stays in loop', looping(), { type: 'tap', noteId: 'n4' }, { ...looping(), cursorJumpNoteId: 'n4' }],
    ['looping: tap before loop clears to idle and jumps cursor', looping(), { type: 'tap', noteId: 'n1' }, { ...idle, cursorJumpNoteId: 'n1' }],
    ['looping: tap after loop clears to idle and jumps cursor', looping(), { type: 'tap', noteId: 'n5' }, { ...idle, cursorJumpNoteId: 'n5' }],
    ['looping: outsideTap is no-op', looping(), { type: 'outsideTap' }, looping()],
    ['looping: reset returns to idle', looping(), { type: 'reset' }, idle],
    ['any: setLoop normalizes order and jumps to start', idle, { type: 'setLoop', range: { startNoteId: 'n5', endNoteId: 'n2' } }, { ...looping('n2', 'n5'), cursorJumpNoteId: 'n2' }],
  ])('%s', (_desc, from, action, expected) => {
    expect(noteLoopReducer(from, action, solo)).toEqual(expected);
  });

  it.each([
    ['n2', true],
    ['n3', true],
    ['n4', true],
    ['n1', false],
    ['n5', false],
    ['nonexistent', false],
  ])('isNoteInLoop identifies note %s in n2..n4 as %s (handles inverted defensively)', (id, expected) => {
    expect(isNoteInLoop(id, { startNoteId: 'n2', endNoteId: 'n4' }, solo)).toBe(expected);
    expect(isNoteInLoop(id, { startNoteId: 'n4', endNoteId: 'n2' }, solo)).toBe(expected);
  });

  it('createNoteLoopReducer binds soloNoteIds for standard 2-argument reducer', () => {
    const reducer = createNoteLoopReducer(solo);
    const armedState = reducer(idle, { type: 'hold', noteId: 'n2' });
    expect(reducer(armedState, { type: 'tap', noteId: 'n4' })).toEqual({
      status: 'looping',
      range: { startNoteId: 'n2', endNoteId: 'n4' },
      armedNoteId: null,
      cursorJumpNoteId: 'n2',
    });
  });
});
