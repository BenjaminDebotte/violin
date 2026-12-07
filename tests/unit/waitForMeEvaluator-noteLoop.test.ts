import { describe, it, expect } from 'vitest';
import type { PlayableNote, PitchSample } from '../../src/types/music';
import { WaitForMeEvaluator } from '../../src/modules/practice-coach/waitForMeEvaluator';

function createSoloNote(
  id: string,
  measureNumber: number,
  midiNumber: number,
  freq440: number,
): PlayableNote {
  return {
    id,
    measureNumber,
    partIndex: 0,
    isSolo: true,
    pitch: {
      step: 'A',
      alter: 0,
      octave: 4,
      midiNumber,
      label: `N-${midiNumber}`,
      frequencyHz440: freq440,
    },
    startBeat: (measureNumber - 1) * 4,
    durationBeats: 1,
    startTimeMs: (measureNumber - 1) * 2000,
    durationMs: 500,
    cursorStepIndex: 1,
    tiedNoteIds: [],
  };
}

function createSample(frequencyHz: number, audioTimeSec: number, rms = 0.1): PitchSample {
  return {
    frequencyHz,
    audioTimeSec,
    clarity: 0.95,
    rms,
  };
}

describe('WaitForMeEvaluator note-to-note loop & jumpToNote', () => {
  // 4 notes: n1 (bar 1), n2 (bar 1), n3 (bar 2), n4 (bar 3)
  const notes: PlayableNote[] = [
    createSoloNote('n1', 1, 69, 440.0),   // A4
    createSoloNote('n2', 1, 71, 493.88),  // B4
    createSoloNote('n3', 2, 72, 523.25),  // C5
    createSoloNote('n4', 3, 74, 587.33),  // D5
  ];

  describe('noteLoop initialization and slicing', () => {
    it('slices active notes mid-bar between two note ids', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        noteLoop: { startNoteId: 'n2', endNoteId: 'n3' },
      });

      expect(evaluator.activeNotes.map((n) => n.id)).toEqual(['n2', 'n3']);
      expect(evaluator.currentNote?.id).toBe('n2');
      expect(evaluator.noteLoop).toEqual({ startNoteId: 'n2', endNoteId: 'n3' });
    });

    it('handles single-note loops', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        noteLoop: { startNoteId: 'n2', endNoteId: 'n2' },
      });

      expect(evaluator.activeNotes.map((n) => n.id)).toEqual(['n2']);
      expect(evaluator.currentNote?.id).toBe('n2');
    });

    it('handles inverted noteLoop range by normalizing to score order', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        noteLoop: { startNoteId: 'n3', endNoteId: 'n1' },
      });

      expect(evaluator.activeNotes.map((n) => n.id)).toEqual(['n1', 'n2', 'n3']);
      expect(evaluator.currentNote?.id).toBe('n1');
    });

    it('updates noteLoop dynamically via setNoteLoop', () => {
      const evaluator = new WaitForMeEvaluator({ notes });
      expect(evaluator.activeNotes.length).toBe(4);

      evaluator.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
      expect(evaluator.activeNotes.map((n) => n.id)).toEqual(['n2', 'n3', 'n4']);
      expect(evaluator.currentNote?.id).toBe('n2');

      evaluator.setNoteLoop(null);
      expect(evaluator.activeNotes.map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'n4']);
      expect(evaluator.currentNote?.id).toBe('n1');
    });
  });

  describe('loop wrap-around and loopRestarted', () => {
    it('wraps around to start note of mid-bar loop and sets loopRestarted', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        holdDurationSec: 0.15,
        toleranceCents: 15,
        noteLoop: { startNoteId: 'n2', endNoteId: 'n3' },
      });

      // Complete n2 (B4 = 493.88)
      evaluator.processPitch(createSample(493.88, 1.0));
      let res = evaluator.processPitch(createSample(493.88, 1.16));
      expect(res.advanced).toBe(true);
      expect(res.nextNote?.id).toBe('n3');
      expect(res.loopRestarted).toBe(false);

      // Complete n3 (C5 = 523.25)
      evaluator.processPitch(createSample(523.25, 2.0));
      res = evaluator.processPitch(createSample(523.25, 2.16));
      expect(res.advanced).toBe(true);
      expect(res.completedNote?.id).toBe('n3');
      expect(res.loopRestarted).toBe(true);
      expect(res.isComplete).toBe(false);
      expect(res.nextNote?.id).toBe('n2');
      expect(evaluator.currentNote?.id).toBe('n2');
    });

    it('wraps around on single-note loop', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        holdDurationSec: 0.15,
        toleranceCents: 15,
        noteLoop: { startNoteId: 'n2', endNoteId: 'n2' },
      });

      // Complete n2
      evaluator.processPitch(createSample(493.88, 1.0));
      const res = evaluator.processPitch(createSample(493.88, 1.16));
      expect(res.advanced).toBe(true);
      expect(res.completedNote?.id).toBe('n2');
      expect(res.loopRestarted).toBe(true);
      expect(res.isComplete).toBe(false);
      expect(res.nextNote?.id).toBe('n2');
      expect(evaluator.currentNote?.id).toBe('n2');
    });
  });

  describe('jumpToNote', () => {
    it('moves currentIndex to the target note inside activeNotes and returns true', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        holdDurationSec: 0.15,
      });

      expect(evaluator.currentNote?.id).toBe('n1');

      const jumped = evaluator.jumpToNote('n3');
      expect(jumped).toBe(true);
      expect(evaluator.currentNote?.id).toBe('n3');
      expect(evaluator.currentIndex).toBe(2);
    });

    it('returns false and does not change cursor when note is not in activeNotes', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        noteLoop: { startNoteId: 'n2', endNoteId: 'n3' },
      });

      const jumped = evaluator.jumpToNote('n1'); // outside active loop
      expect(jumped).toBe(false);
      expect(evaluator.currentNote?.id).toBe('n2');
    });

    it('resets accumulated hold progress when jumping', () => {
      const evaluator = new WaitForMeEvaluator({
        notes,
        holdDurationSec: 0.5,
      });

      // Partially hold n1
      evaluator.processPitch(createSample(440.0, 1.0));
      evaluator.processPitch(createSample(440.0, 1.2));
      expect(evaluator.holdProgress).toBeGreaterThan(0);

      evaluator.jumpToNote('n2');
      expect(evaluator.holdProgress).toBe(0);
      expect(evaluator.accumulatedHoldSec).toBe(0);
    });

    it('clears awaitingReattack when jumping', () => {
      // 2 identical notes
      const sameNotes: PlayableNote[] = [
        createSoloNote('a1', 1, 69, 440.0),
        createSoloNote('a2', 1, 69, 440.0),
        createSoloNote('b1', 2, 71, 493.88),
      ];

      const evaluator = new WaitForMeEvaluator({
        notes: sameNotes,
        holdDurationSec: 0.15,
      });

      // Complete a1 -> arms reattack for a2
      evaluator.processPitch(createSample(440.0, 1.0, 0.1));
      const res = evaluator.processPitch(createSample(440.0, 1.16, 0.1));
      expect(res.awaitingReattack).toBe(true);
      expect(evaluator.awaitingReattack).toBe(true);

      // Jump to b1
      evaluator.jumpToNote('b1');
      expect(evaluator.awaitingReattack).toBe(false);
    });
  });
});
