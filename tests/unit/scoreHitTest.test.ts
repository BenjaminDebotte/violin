import { describe, it, expect } from 'vitest';
import type { PlayableNote } from '../../src/types/music';
import {
  findNearestSoloNote,
  hitTestSoloNote,
  NOTE_SNAP_RADIUS_PX,
} from '../../src/components/score/scoreHitTest';

const createNote = (id: string, opts: { hasPitch?: boolean; tiedNoteIds?: string[] } = {}): PlayableNote => ({
  id,
  measureNumber: 1,
  partIndex: 0,
  isSolo: true,
  tiedNoteIds: opts.tiedNoteIds ?? [],
  cursorStepIndex: 0,
  pitch:
    opts.hasPitch ?? true
      ? { step: 'A', alter: 0, octave: 4, midiNumber: 69, label: 'A4', frequencyHz440: 440 }
      : null,
  startBeat: 0,
  durationBeats: 1,
  startTimeMs: 0,
  durationMs: 500,
});

function addNoteEl(
  container: HTMLElement,
  id: string,
  left: number,
  top: number,
  width = 10,
  height = 10,
): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-note-id', id);
  el.getBoundingClientRect = () =>
    ({
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;
  container.appendChild(el);
  return el;
}

describe('scoreHitTest', () => {
  it('exports NOTE_SNAP_RADIUS_PX as 28', () => {
    expect(NOTE_SNAP_RADIUS_PX).toBe(28);
  });

  it.each([
    ['within 28 px (dist 10)', 115, 105, 'p0-m1-n1'],
    ['farther than 28 px (dist 45)', 150, 105, null],
  ])('finds nearest solo note: %s', (_desc, clientX, clientY, expectedId) => {
    const container = document.createElement('div');
    addNoteEl(container, 'p0-m1-n1', 100, 100);
    const hit = findNearestSoloNote({ clientX, clientY }, container, [createNote('p0-m1-n1')]);
    expect(hit?.id ?? null).toBe(expectedId);
  });

  it('resolves tied continuation note elements to head note', () => {
    const container = document.createElement('div');
    addNoteEl(container, 'p0-m1-n1', 50, 100);
    addNoteEl(container, 'p0-m2-n0', 200, 100);
    const headNote = createNote('p0-m1-n1', { tiedNoteIds: ['p0-m1-n1', 'p0-m2-n0'] });
    const hit = findNearestSoloNote({ clientX: 205, clientY: 105 }, container, [headNote]);
    expect(hit?.id).toBe('p0-m1-n1');
  });

  it.each([
    ['rest element (null pitch)', [createNote('rest-1', { hasPitch: false })], 'rest-1'],
    ['non-solo instrument', [createNote('p0-solo')], 'p1-accompaniment'],
  ])('ignores %s', (_desc, timeline, elId) => {
    const container = document.createElement('div');
    addNoteEl(container, elId, 100, 100);
    expect(findNearestSoloNote({ clientX: 105, clientY: 105 }, container, timeline)).toBeNull();
  });

  it('picks closest note when multiple notes are within 28 px', () => {
    const container = document.createElement('div');
    addNoteEl(container, 'n1', 100, 100);
    addNoteEl(container, 'n2', 130, 100);
    const notes = [createNote('n1'), createNote('n2')];
    expect(findNearestSoloNote({ clientX: 115, clientY: 105 }, container, notes)?.id).toBe('n1');
    expect(findNearestSoloNote({ clientX: 126, clientY: 105 }, container, notes)?.id).toBe('n2');
  });

  it('hitTestSoloNote returns element and centre info', () => {
    const container = document.createElement('div');
    const el = addNoteEl(container, 'n1', 100, 50, 20, 20);
    const res = hitTestSoloNote({ clientX: 112, clientY: 60 }, container, [createNote('n1')]);
    expect(res).not.toBeNull();
    expect(res?.note.id).toBe('n1');
    expect(res?.element).toBe(el);
    expect(res?.centre).toEqual({ x: 110, y: 60 });
    expect(res?.distance).toBe(2);
  });
});
