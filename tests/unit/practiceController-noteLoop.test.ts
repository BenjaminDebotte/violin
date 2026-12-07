import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { ScoreTimeline, PlayableNote, PitchSample } from '../../src/types/music';
import { PracticeController } from '../../src/modules/practice-coach/practiceController';
import { AudioPlaybackEngine } from '../../src/modules/audio-playback/audioEngine';

function createMockAudioContext(): AudioContext {
  return {
    currentTime: 0,
    state: 'running',
    destination: {},
    sampleRate: 44100,
    createGain: vi.fn(() => ({
      gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createOscillator: vi.fn(() => ({
      frequency: { value: 440, setValueAtTime: vi.fn() },
      type: 'sine',
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })),
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  } as unknown as AudioContext;
}

function createSoloNote(id: string, m: number, midi: number, freq: number, cursorStepIndex: number): PlayableNote {
  return {
    id, measureNumber: m, partIndex: 0, isSolo: true, tiedNoteIds: [], cursorStepIndex,
    pitch: { step: 'A', alter: 0, octave: 4, midiNumber: midi, label: `N-${midi}`, frequencyHz440: freq },
    startBeat: (m - 1) * 4, durationBeats: 1, startTimeMs: (m - 1) * 2000, durationMs: 500,
  };
}

function createTimeline(): ScoreTimeline {
  return {
    scoreId: 'test-score', title: 'Test Score', initialTempoBpm: 120, accompanimentNotes: [], totalDurationMs: 6000, totalBeats: 12,
    measures: [1, 2, 3].map((m) => ({ measureNumber: m, startBeat: (m - 1) * 4, durationBeats: 4, tempoBpm: 120, timeSignature: { beats: 4, beatType: 4 } })),
    soloNotes: [
      createSoloNote('n1', 1, 69, 440.0, 1),
      createSoloNote('n2', 1, 71, 493.88, 2),
      createSoloNote('n3', 2, 72, 523.25, 3),
      createSoloNote('n4', 3, 74, 587.33, 4),
      createSoloNote('n5', 3, 76, 659.25, 5),
    ],
  };
}

const sample = (freq: number, time: number): PitchSample => ({ frequencyHz: freq, audioTimeSec: time, clarity: 0.95, rms: 0.1 });

describe('PracticeController noteLoop and jumpToNote', () => {
  let audioEngine: AudioPlaybackEngine;
  let timeline: ScoreTimeline;
  let controllers: PracticeController[] = [];

  beforeEach(() => {
    audioEngine = new AudioPlaybackEngine({
      audioContext: createMockAudioContext(),
      soundfontEnabled: false,
    });
    timeline = createTimeline();
    controllers = [];
  });

  afterEach(() => {
    for (const c of controllers) {
      try {
        c.stop();
      } catch {}
      c.dispose();
    }
  });

  function makeController(
    mode: 'wait-for-me' | 'play-along' = 'wait-for-me',
    holdDurationSec?: number,
  ): PracticeController {
    const c = new PracticeController({ timeline, audioEngine, settings: { mode }, holdDurationSec });
    controllers.push(c);
    return c;
  }

  it('sets noteLoop and repositions activeNote and cursorStepIndex to loop start', () => {
    const c = makeController();
    expect(c.activeNote?.id).toBe('n1');

    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(c.noteLoop).toEqual({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(c.activeNote?.id).toBe('n2');
    expect(c.cursorStepIndex).toBe(2);
  });

  it('jumps to a note via jumpToNote in Wait-for-Me mode', () => {
    const c = makeController();
    expect(c.jumpToNote('n3')).toBe(true);
    expect(c.activeNote?.id).toBe('n3');
    expect(c.cursorStepIndex).toBe(3);
    expect(c.currentMeasureNumber).toBe(2);
  });

  it('rejects jumpToNote in Play-Along mode', () => {
    const c = makeController('play-along');
    expect(c.jumpToNote('n3')).toBe(false);
  });

  it('increments loopCount when noteLoop wraps in Wait-for-Me', async () => {
    const c = makeController('wait-for-me', 0.15);
    c.setNoteLoop({ startNoteId: 'n1', endNoteId: 'n2' });
    await c.start();
    expect(c.loopCount).toBe(0);

    c.handlePitchSample(sample(440.0, 1.0));
    c.handlePitchSample(sample(440.0, 1.16));
    expect(c.activeNote?.id).toBe('n2');
    expect(c.loopCount).toBe(0);

    c.handlePitchSample(sample(493.88, 2.0));
    c.handlePitchSample(sample(493.88, 2.16));
    expect(c.activeNote?.id).toBe('n1');
    expect(c.loopCount).toBe(1);
  });

  it('resets loopCount to 0 when setNoteLoop sets a new range', async () => {
    const c = makeController('wait-for-me', 0.15);
    c.setNoteLoop({ startNoteId: 'n1', endNoteId: 'n2' });
    await c.start();

    c.handlePitchSample(sample(440.0, 1.0));
    c.handlePitchSample(sample(440.0, 1.16));
    c.handlePitchSample(sample(493.88, 2.0));
    c.handlePitchSample(sample(493.88, 2.16));
    expect(c.loopCount).toBe(1);

    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(c.loopCount).toBe(0);
  });

  it('clears noteLoop with setNoteLoop(null)', () => {
    const c = makeController();
    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(c.activeNote?.id).toBe('n2');

    c.setNoteLoop(null);
    expect(c.noteLoop).toBeNull();
    expect(c.activeNote?.id).toBe('n1');
  });

  it('preserves pre-session jumpToNote position when starting Wait-for-Me session', async () => {
    const c = makeController();
    expect(c.jumpToNote('n5')).toBe(true);
    expect(c.activeNote?.id).toBe('n5');

    await c.start();
    expect(c.activeNote?.id).toBe('n5');

    c.stop();
    expect(c.activeNote?.id).toBe('n1');

    await c.start();
    expect(c.activeNote?.id).toBe('n1');
  });

  it('preserves note within active loop when jumped before start', async () => {
    const c = makeController();
    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(c.activeNote?.id).toBe('n2');

    expect(c.jumpToNote('n3')).toBe(true);
    expect(c.activeNote?.id).toBe('n3');

    await c.start();
    expect(c.activeNote?.id).toBe('n3');

    c.stop();
    expect(c.activeNote?.id).toBe('n2');

    await c.start();
    expect(c.activeNote?.id).toBe('n2');
  });

  it('does not reset cursor or loopCount on redundant setNoteLoop with unchanged range', () => {
    const c = makeController();
    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(c.activeNote?.id).toBe('n2');

    c.jumpToNote('n3');
    expect(c.activeNote?.id).toBe('n3');

    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(c.activeNote?.id).toBe('n3');

    c.setNoteLoop(null);
    expect(c.activeNote?.id).toBe('n1');
    c.jumpToNote('n5');
    expect(c.activeNote?.id).toBe('n5');

    c.setNoteLoop(null);
    expect(c.activeNote?.id).toBe('n5');
  });

  it('resets cursor to loop start when a new loop is set', () => {
    const c = makeController();
    c.jumpToNote('n5');
    expect(c.activeNote?.id).toBe('n5');

    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(c.activeNote?.id).toBe('n2');

    c.setNoteLoop({ startNoteId: 'n3', endNoteId: 'n5' });
    expect(c.activeNote?.id).toBe('n3');
  });

  it('allows jumping outside loop when range is cleared synchronously, and redundant setNoteLoop preserves jump', () => {
    const c = makeController();
    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(c.activeNote?.id).toBe('n2');

    c.setNoteLoop(null);
    expect(c.jumpToNote('n5')).toBe(true);
    expect(c.activeNote?.id).toBe('n5');

    c.setNoteLoop(null);
    expect(c.activeNote?.id).toBe('n5');
  });

  it('allows holding inside loop to clear loop and jump to held note', () => {
    const c = makeController();
    c.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(c.activeNote?.id).toBe('n2');

    c.setNoteLoop(null);
    expect(c.jumpToNote('n3')).toBe(true);
    expect(c.activeNote?.id).toBe('n3');

    c.setNoteLoop(null);
    expect(c.activeNote?.id).toBe('n3');
  });
});
