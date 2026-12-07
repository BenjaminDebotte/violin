import { describe, it, expect } from 'vitest';
import type { PlayableNote } from '../../src/types/music';
import {
  findNearestSoloNote,
  hitTestSoloNote,
  NOTE_SNAP_RADIUS_PX,
} from '../../src/components/score/scoreHitTest';

function createNote(
  id: string,
  opts: {
    measureNumber?: number;
    isSolo?: boolean;
    hasPitch?: boolean;
    tiedNoteIds?: string[];
  } = {},
): PlayableNote {
  const hasPitch = opts.hasPitch ?? true;
  return {
    id,
    measureNumber: opts.measureNumber ?? 1,
    partIndex: 0,
    isSolo: opts.isSolo ?? true,
    pitch: hasPitch
      ? {
          step: 'A',
          alter: 0,
          octave: 4,
          midiNumber: 69,
          label: 'A4',
          frequencyHz440: 440,
        }
      : null,
    startBeat: 0,
    durationBeats: 1,
    startTimeMs: 0,
    durationMs: 500,
    cursorStepIndex: 0,
    tiedNoteIds: opts.tiedNoteIds ?? [],
  };
}

function mockElementRect(el: Element, left: number, top: number, width = 10, height = 10): void {
  el.getBoundingClientRect = () => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect);
}

describe('scoreHitTest', () => {
  it('exports NOTE_SNAP_RADIUS_PX as 28', () => {
    expect(NOTE_SNAP_RADIUS_PX).toBe(28);
  });

  it('finds the nearest solo note within 28 px', () => {
    const container = document.createElement('div');
    const noteEl = document.createElement('div');
    noteEl.setAttribute('data-note-id', 'p0-m1-n1');
    mockElementRect(noteEl, 100, 100, 10, 10); // center is 105, 105
    container.appendChild(noteEl);

    const soloNotes = [createNote('p0-m1-n1')];

    // Tap at (115, 105): dx=10, dy=0 -> dist=10 <= 28
    const hit = findNearestSoloNote({ clientX: 115, clientY: 105 }, container, soloNotes);
    expect(hit?.id).toBe('p0-m1-n1');
  });

  it('returns null when the pointer is farther than 28 px from any note', () => {
    const container = document.createElement('div');
    const noteEl = document.createElement('div');
    noteEl.setAttribute('data-note-id', 'p0-m1-n1');
    mockElementRect(noteEl, 100, 100, 10, 10); // center is 105, 105
    container.appendChild(noteEl);

    const soloNotes = [createNote('p0-m1-n1')];

    // Tap at (150, 105): dx=45 > 28
    const hit = findNearestSoloNote({ clientX: 150, clientY: 105 }, container, soloNotes);
    expect(hit).toBeNull();
  });

  it('resolves tied continuation note elements to the head note', () => {
    const container = document.createElement('div');

    // Head note element
    const headEl = document.createElement('div');
    headEl.setAttribute('data-note-id', 'p0-m1-n1');
    mockElementRect(headEl, 50, 100, 10, 10);
    container.appendChild(headEl);

    // Tied continuation note element (e.g. across barline)
    const contEl = document.createElement('div');
    contEl.setAttribute('data-note-id', 'p0-m2-n0');
    mockElementRect(contEl, 200, 100, 10, 10); // center 205, 105
    container.appendChild(contEl);

    const headNote = createNote('p0-m1-n1', { tiedNoteIds: ['p0-m1-n1', 'p0-m2-n0'] });
    const soloNotes = [headNote];

    // Tapping near continuation element (205, 105) resolves to head note
    const hit = findNearestSoloNote({ clientX: 205, clientY: 105 }, container, soloNotes);
    expect(hit?.id).toBe('p0-m1-n1');
  });

  it('ignores rest note elements (pitch is null in timeline)', () => {
    const container = document.createElement('div');
    const restEl = document.createElement('div');
    restEl.setAttribute('data-note-id', 'rest-1');
    mockElementRect(restEl, 100, 100, 10, 10);
    container.appendChild(restEl);

    const restNote = createNote('rest-1', { hasPitch: false });
    const hit = findNearestSoloNote({ clientX: 105, clientY: 105 }, container, [restNote]);
    expect(hit).toBeNull();
  });

  it('ignores non-solo instruments (not in soloNotes timeline)', () => {
    const container = document.createElement('div');
    const pianoEl = document.createElement('div');
    pianoEl.setAttribute('data-note-id', 'p1-m1-n1'); // piano accompaniment
    mockElementRect(pianoEl, 100, 100, 10, 10);
    container.appendChild(pianoEl);

    const violinSolo = createNote('p0-m1-n1');
    const hit = findNearestSoloNote({ clientX: 105, clientY: 105 }, container, [violinSolo]);
    expect(hit).toBeNull();
  });

  it('picks the closest note when multiple notes are within 28 px', () => {
    const container = document.createElement('div');

    const note1 = document.createElement('div');
    note1.setAttribute('data-note-id', 'n1');
    mockElementRect(note1, 100, 100, 10, 10); // center 105, 105
    container.appendChild(note1);

    const note2 = document.createElement('div');
    note2.setAttribute('data-note-id', 'n2');
    mockElementRect(note2, 130, 100, 10, 10); // center 135, 105
    container.appendChild(note2);

    const soloNotes = [createNote('n1'), createNote('n2')];

    // Tap at (115, 105): dist to n1 is 10 px, dist to n2 is 20 px
    const hit = findNearestSoloNote({ clientX: 115, clientY: 105 }, container, soloNotes);
    expect(hit?.id).toBe('n1');

    // Tap at (126, 105): dist to n1 is 21 px, dist to n2 is 9 px
    const hit2 = findNearestSoloNote({ clientX: 126, clientY: 105 }, container, soloNotes);
    expect(hit2?.id).toBe('n2');
  });

  it('hitTestSoloNote returns element and centre info', () => {
    const container = document.createElement('div');
    const noteEl = document.createElement('div');
    noteEl.setAttribute('data-note-id', 'n1');
    mockElementRect(noteEl, 100, 50, 20, 20); // center 110, 60
    container.appendChild(noteEl);

    const soloNotes = [createNote('n1')];
    const res = hitTestSoloNote({ clientX: 112, clientY: 60 }, container, soloNotes);

    expect(res).not.toBeNull();
    expect(res?.note.id).toBe('n1');
    expect(res?.element).toBe(noteEl);
    expect(res?.centre).toEqual({ x: 110, y: 60 });
    expect(res?.distance).toBe(2);
  });
});
