import { describe, it, expect } from 'vitest';
import type { PlayableNote, PitchSample } from '../../src/types/music';
import { WaitForMeEvaluator } from '../../src/modules/practice-coach/waitForMeEvaluator';

const note = (id: string, m: number, midi: number, freq: number): PlayableNote => ({
  id,
  measureNumber: m,
  partIndex: 0,
  isSolo: true,
  tiedNoteIds: [],
  cursorStepIndex: 1,
  pitch: { step: 'A', alter: 0, octave: 4, midiNumber: midi, label: `N-${midi}`, frequencyHz440: freq },
  startBeat: (m - 1) * 4,
  durationBeats: 1,
  startTimeMs: (m - 1) * 2000,
  durationMs: 500,
});

const sample = (freq: number, time: number, rms = 0.1): PitchSample => ({
  frequencyHz: freq,
  audioTimeSec: time,
  clarity: 0.95,
  rms,
});

describe('WaitForMeEvaluator note-to-note loop & jumpToNote', () => {
  const notes = [
    note('n1', 1, 69, 440.0),
    note('n2', 1, 71, 493.88),
    note('n3', 2, 72, 523.25),
    note('n4', 3, 74, 587.33),
  ];

  it.each([
    ['slices active notes mid-bar', { startNoteId: 'n2', endNoteId: 'n3' }, ['n2', 'n3'], 'n2'],
    ['handles single-note loops', { startNoteId: 'n2', endNoteId: 'n2' }, ['n2'], 'n2'],
    ['normalizes inverted noteLoop range to score order', { startNoteId: 'n3', endNoteId: 'n1' }, ['n1', 'n2', 'n3'], 'n1'],
  ])('%s', (_desc, range, expectedIds, expectedCurrent) => {
    const evaluator = new WaitForMeEvaluator({ notes, noteLoop: range });
    expect(evaluator.activeNotes.map((n) => n.id)).toEqual(expectedIds);
    expect(evaluator.currentNote?.id).toBe(expectedCurrent);
    if (range.startNoteId === 'n2' && range.endNoteId === 'n3') {
      expect(evaluator.noteLoop).toEqual(range);
    }
  });

  it('updates noteLoop dynamically via setNoteLoop and null', () => {
    const evaluator = new WaitForMeEvaluator({ notes });
    expect(evaluator.activeNotes.length).toBe(4);

    evaluator.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(evaluator.activeNotes.map((n) => n.id)).toEqual(['n2', 'n3', 'n4']);
    expect(evaluator.currentNote?.id).toBe('n2');

    evaluator.setNoteLoop(null);
    expect(evaluator.activeNotes.map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(evaluator.currentNote?.id).toBe('n1');
  });

  it.each([
    ['mid-bar range (n2..n3)', { startNoteId: 'n2', endNoteId: 'n3' }, 523.25, 'n2'],
    ['single-note loop (n2..n2)', { startNoteId: 'n2', endNoteId: 'n2' }, 493.88, 'n2'],
  ])('wraps around and sets loopRestarted on %s', (_desc, range, lastNoteFreq, restartNoteId) => {
    const evaluator = new WaitForMeEvaluator({ notes, holdDurationSec: 0.15, toleranceCents: 15, noteLoop: range });
    if (range.startNoteId !== range.endNoteId) {
      evaluator.processPitch(sample(493.88, 1.0));
      const mid = evaluator.processPitch(sample(493.88, 1.16));
      expect(mid.advanced).toBe(true);
      expect(mid.loopRestarted).toBe(false);
    }
    evaluator.processPitch(sample(lastNoteFreq, 2.0));
    const res = evaluator.processPitch(sample(lastNoteFreq, 2.16));
    expect(res.advanced).toBe(true);
    expect(res.loopRestarted).toBe(true);
    expect(res.isComplete).toBe(false);
    expect(res.nextNote?.id).toBe(restartNoteId);
    expect(evaluator.currentNote?.id).toBe(restartNoteId);
  });

  it('jumps to note within activeNotes, rejecting targets outside range', () => {
    const evaluator = new WaitForMeEvaluator({ notes, noteLoop: { startNoteId: 'n2', endNoteId: 'n3' } });
    expect(evaluator.jumpToNote('n1')).toBe(false);
    expect(evaluator.currentNote?.id).toBe('n2');

    expect(evaluator.jumpToNote('n3')).toBe(true);
    expect(evaluator.currentNote?.id).toBe('n3');
    expect(evaluator.currentIndex).toBe(1);
  });

  it('resets accumulated hold progress and awaitingReattack when jumping', () => {
    const sameNotes = [note('a1', 1, 69, 440.0), note('a2', 1, 69, 440.0), note('b1', 2, 71, 493.88)];
    const evaluator = new WaitForMeEvaluator({ notes: sameNotes, holdDurationSec: 0.5 });

    evaluator.processPitch(sample(440.0, 1.0));
    evaluator.processPitch(sample(440.0, 1.2));
    expect(evaluator.holdProgress).toBeGreaterThan(0);

    evaluator.jumpToNote('b1');
    expect(evaluator.holdProgress).toBe(0);
    expect(evaluator.accumulatedHoldSec).toBe(0);

    const reattackEvaluator = new WaitForMeEvaluator({ notes: sameNotes, holdDurationSec: 0.15 });
    reattackEvaluator.processPitch(sample(440.0, 1.0, 0.1));
    const res = reattackEvaluator.processPitch(sample(440.0, 1.16, 0.1));
    expect(res.awaitingReattack).toBe(true);
    expect(reattackEvaluator.awaitingReattack).toBe(true);
    reattackEvaluator.jumpToNote('b1');
    expect(reattackEvaluator.awaitingReattack).toBe(false);
  });
});
