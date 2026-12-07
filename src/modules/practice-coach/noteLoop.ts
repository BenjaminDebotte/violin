import type { NoteLoopRange } from '../../types/music';

export type NoteLoopStatus = 'idle' | 'armed' | 'looping';

export interface NoteLoopState {
  readonly status: NoteLoopStatus;
  readonly range: NoteLoopRange | null;
  readonly armedNoteId: string | null;
  readonly cursorJumpNoteId: string | null;
}

export type NoteLoopEvent =
  | { readonly type: 'tap'; readonly noteId: string }
  | { readonly type: 'hold'; readonly noteId: string }
  | { readonly type: 'outsideTap' }
  | { readonly type: 'emptyScoreTap' }
  | { readonly type: 'reset' }
  | { readonly type: 'setLoop'; readonly range: NoteLoopRange };

export const INITIAL_NOTE_LOOP_STATE: NoteLoopState = Object.freeze({
  status: 'idle',
  range: null,
  armedNoteId: null,
  cursorJumpNoteId: null,
});

/**
 * Checks if a note is contained within a loop range (inclusive of boundaries)
 * based on the score order in orderedSoloNoteIds.
 */
export function isNoteInLoop(
  noteId: string,
  range: NoteLoopRange,
  orderedSoloNoteIds: readonly string[],
): boolean {
  const startIdx = orderedSoloNoteIds.indexOf(range.startNoteId);
  const endIdx = orderedSoloNoteIds.indexOf(range.endNoteId);
  const noteIdx = orderedSoloNoteIds.indexOf(noteId);

  if (startIdx === -1 || endIdx === -1 || noteIdx === -1) {
    return false;
  }

  const [minIdx, maxIdx] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
  return noteIdx >= minIdx && noteIdx <= maxIdx;
}

/**
 * Normalizes two note IDs into a NoteLoopRange in score order.
 * If either note is not found in orderedSoloNoteIds, returns null.
 */
export function normalizeNoteLoopRange(
  noteA: string,
  noteB: string,
  orderedSoloNoteIds: readonly string[],
): NoteLoopRange | null {
  const idxA = orderedSoloNoteIds.indexOf(noteA);
  const idxB = orderedSoloNoteIds.indexOf(noteB);

  if (idxA === -1 || idxB === -1) {
    return null;
  }

  if (idxA <= idxB) {
    return { startNoteId: noteA, endNoteId: noteB };
  }
  return { startNoteId: noteB, endNoteId: noteA };
}

/**
 * Pure state machine reducer for note-to-note looping (Spec §3.2).
 */
export function noteLoopReducer(
  state: NoteLoopState,
  event: NoteLoopEvent,
  orderedSoloNoteIds: readonly string[],
): NoteLoopState {
  switch (event.type) {
    case 'reset': {
      return INITIAL_NOTE_LOOP_STATE;
    }

    case 'outsideTap': {
      if (state.status === 'armed') {
        return INITIAL_NOTE_LOOP_STATE;
      }
      return state;
    }

    case 'emptyScoreTap': {
      return state;
    }

    case 'setLoop': {
      const normalized = normalizeNoteLoopRange(
        event.range.startNoteId,
        event.range.endNoteId,
        orderedSoloNoteIds,
      );
      if (!normalized) {
        return state;
      }
      return {
        status: 'looping',
        range: normalized,
        armedNoteId: null,
        cursorJumpNoteId: normalized.startNoteId,
      };
    }

    case 'hold': {
      const noteIdx = orderedSoloNoteIds.indexOf(event.noteId);
      if (noteIdx === -1) {
        return state;
      }

      if (state.status === 'idle') {
        return {
          status: 'armed',
          range: null,
          armedNoteId: event.noteId,
          cursorJumpNoteId: null,
        };
      }

      if (state.status === 'armed') {
        return {
          status: 'armed',
          range: null,
          armedNoteId: event.noteId,
          cursorJumpNoteId: null,
        };
      }

      if (state.status === 'looping') {
        // Holding on any note clears the loop and moves cursor to the held note
        return {
          status: 'idle',
          range: null,
          armedNoteId: null,
          cursorJumpNoteId: event.noteId,
        };
      }

      return state;
    }

    case 'tap': {
      const noteIdx = orderedSoloNoteIds.indexOf(event.noteId);
      if (noteIdx === -1) {
        return state;
      }

      if (state.status === 'idle') {
        return {
          status: 'idle',
          range: null,
          armedNoteId: null,
          cursorJumpNoteId: event.noteId,
        };
      }

      if (state.status === 'armed' && state.armedNoteId) {
        const range = normalizeNoteLoopRange(
          state.armedNoteId,
          event.noteId,
          orderedSoloNoteIds,
        );
        if (!range) {
          return state;
        }
        return {
          status: 'looping',
          range,
          armedNoteId: null,
          cursorJumpNoteId: range.startNoteId,
        };
      }

      if (state.status === 'looping' && state.range) {
        if (isNoteInLoop(event.noteId, state.range, orderedSoloNoteIds)) {
          // Inside loop: keep loop and move cursor
          return {
            ...state,
            cursorJumpNoteId: event.noteId,
          };
        }
        // Outside loop: clear loop and jump cursor
        return {
          status: 'idle',
          range: null,
          armedNoteId: null,
          cursorJumpNoteId: event.noteId,
        };
      }

      return state;
    }

    default:
      return state;
  }
}

/**
 * Creates a standard (state, event) => state reducer closed over orderedSoloNoteIds.
 */
export function createNoteLoopReducer(
  orderedSoloNoteIds: readonly string[],
): (state: NoteLoopState, event: NoteLoopEvent) => NoteLoopState {
  return (state, event) => noteLoopReducer(state, event, orderedSoloNoteIds);
}
