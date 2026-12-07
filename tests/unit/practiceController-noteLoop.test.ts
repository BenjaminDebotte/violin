import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { ScoreTimeline, PlayableNote, PitchSample } from '../../src/types/music';
import { PracticeController } from '../../src/modules/practice-coach/practiceController';
import { AudioPlaybackEngine } from '../../src/modules/audio-playback/audioEngine';

function createMockAudioContext(currentTime = 0): AudioContext {
  return {
    currentTime,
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

function createSoloNote(
  id: string,
  measureNumber: number,
  midiNumber: number,
  freq440: number,
  cursorStepIndex: number,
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
    cursorStepIndex,
    tiedNoteIds: [],
  };
}

function createTimeline(): ScoreTimeline {
  return {
    scoreId: 'test-score',
    title: 'Test Score',
    initialTempoBpm: 120,
    measures: [
      { measureNumber: 1, startBeat: 0, durationBeats: 4, tempoBpm: 120, timeSignature: { beats: 4, beatType: 4 } },
      { measureNumber: 2, startBeat: 4, durationBeats: 4, tempoBpm: 120, timeSignature: { beats: 4, beatType: 4 } },
      { measureNumber: 3, startBeat: 8, durationBeats: 4, tempoBpm: 120, timeSignature: { beats: 4, beatType: 4 } },
    ],
    soloNotes: [
      createSoloNote('n1', 1, 69, 440.0, 1),
      createSoloNote('n2', 1, 71, 493.88, 2),
      createSoloNote('n3', 2, 72, 523.25, 3),
      createSoloNote('n4', 3, 74, 587.33, 4),
      createSoloNote('n5', 3, 76, 659.25, 5),
    ],
    accompanimentNotes: [],
    totalDurationMs: 6000,
    totalBeats: 12,
  };
}

function createSample(frequencyHz: number, audioTimeSec: number): PitchSample {
  return {
    frequencyHz,
    audioTimeSec,
    clarity: 0.95,
    rms: 0.1,
  };
}

describe('PracticeController noteLoop and jumpToNote', () => {
  let mockCtx: AudioContext;
  let audioEngine: AudioPlaybackEngine;
  let timeline: ScoreTimeline;

  beforeEach(() => {
    mockCtx = createMockAudioContext();
    audioEngine = new AudioPlaybackEngine({
      audioContext: mockCtx,
      soundfontEnabled: false,
    });
    timeline = createTimeline();
  });

  it('sets noteLoop and repositions activeNote and cursorStepIndex to loop start', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    expect(controller.activeNote?.id).toBe('n1');

    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(controller.noteLoop).toEqual({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(controller.activeNote?.id).toBe('n2');
    expect(controller.cursorStepIndex).toBe(2);

    controller.dispose();
  });

  it('jumps to a note via jumpToNote in Wait-for-Me mode', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    const success = controller.jumpToNote('n3');
    expect(success).toBe(true);
    expect(controller.activeNote?.id).toBe('n3');
    expect(controller.cursorStepIndex).toBe(3);
    expect(controller.currentMeasureNumber).toBe(2);

    controller.dispose();
  });

  it('rejects jumpToNote in Play-Along mode', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'play-along' },
    });

    const success = controller.jumpToNote('n3');
    expect(success).toBe(false);

    controller.dispose();
  });

  it('increments loopCount when noteLoop wraps in Wait-for-Me', async () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
      holdDurationSec: 0.15,
    });

    controller.setNoteLoop({ startNoteId: 'n1', endNoteId: 'n2' });
    await controller.start();

    expect(controller.loopCount).toBe(0);

    // Complete n1
    controller.handlePitchSample(createSample(440.0, 1.0));
    controller.handlePitchSample(createSample(440.0, 1.16));
    expect(controller.activeNote?.id).toBe('n2');
    expect(controller.loopCount).toBe(0);

    // Complete n2 -> wraps to n1
    controller.handlePitchSample(createSample(493.88, 2.0));
    controller.handlePitchSample(createSample(493.88, 2.16));
    expect(controller.activeNote?.id).toBe('n1');
    expect(controller.loopCount).toBe(1);

    controller.stop();
    controller.dispose();
  });

  it('resets loopCount to 0 when setNoteLoop sets a new range', async () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
      holdDurationSec: 0.15,
    });

    controller.setNoteLoop({ startNoteId: 'n1', endNoteId: 'n2' });
    await controller.start();

    // Wrap once so loopCount becomes 1
    controller.handlePitchSample(createSample(440.0, 1.0));
    controller.handlePitchSample(createSample(440.0, 1.16));
    controller.handlePitchSample(createSample(493.88, 2.0));
    controller.handlePitchSample(createSample(493.88, 2.16));
    expect(controller.loopCount).toBe(1);

    // Setting a new loop range resets loopCount
    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(controller.loopCount).toBe(0);

    controller.stop();
    controller.dispose();
  });

  it('clears noteLoop with setNoteLoop(null)', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n3' });
    expect(controller.activeNote?.id).toBe('n2');

    controller.setNoteLoop(null);
    expect(controller.noteLoop).toBeNull();
    expect(controller.activeNote?.id).toBe('n1');

    controller.dispose();
  });

  it('preserves pre-session jumpToNote position when starting Wait-for-Me session', async () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    const jumped = controller.jumpToNote('n5');
    expect(jumped).toBe(true);
    expect(controller.activeNote?.id).toBe('n5');

    await controller.start();
    expect(controller.activeNote?.id).toBe('n5');

    // Stop resets to the beginning of the piece/loop
    controller.stop();
    expect(controller.activeNote?.id).toBe('n1');

    // Starting again without jumping starts at the beginning
    await controller.start();
    expect(controller.activeNote?.id).toBe('n1');

    controller.dispose();
  });

  it('preserves note within active loop when jumped before start', async () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(controller.activeNote?.id).toBe('n2');

    // Jump to n3 inside the loop before start
    const jumped = controller.jumpToNote('n3');
    expect(jumped).toBe(true);
    expect(controller.activeNote?.id).toBe('n3');

    await controller.start();
    expect(controller.activeNote?.id).toBe('n3');

    // Stop resets to loop start (n2)
    controller.stop();
    expect(controller.activeNote?.id).toBe('n2');

    await controller.start();
    expect(controller.activeNote?.id).toBe('n2');

    controller.dispose();
  });

  it('does not reset cursor or loopCount on redundant setNoteLoop with unchanged range', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(controller.activeNote?.id).toBe('n2');

    // Move cursor inside loop to n3
    controller.jumpToNote('n3');
    expect(controller.activeNote?.id).toBe('n3');

    // Redundant call with identical range must be a no-op
    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(controller.activeNote?.id).toBe('n3');

    // Redundant call with null when already null must not reset cursor
    controller.setNoteLoop(null);
    expect(controller.activeNote?.id).toBe('n1');
    controller.jumpToNote('n5');
    expect(controller.activeNote?.id).toBe('n5');

    controller.setNoteLoop(null);
    expect(controller.activeNote?.id).toBe('n5');

    controller.dispose();
  });

  it('resets cursor to loop start when a new loop is set', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    controller.jumpToNote('n5');
    expect(controller.activeNote?.id).toBe('n5');

    // Setting a new loop moves cursor to loop start (n2)
    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(controller.activeNote?.id).toBe('n2');

    // Setting a different loop moves cursor to new loop start (n3)
    controller.setNoteLoop({ startNoteId: 'n3', endNoteId: 'n5' });
    expect(controller.activeNote?.id).toBe('n3');

    controller.dispose();
  });

  it('allows jumping outside loop when range is cleared synchronously, and redundant setNoteLoop preserves jump', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(controller.activeNote?.id).toBe('n2');

    // Tapping outside loop: range is cleared to null synchronously before jumpToNote
    controller.setNoteLoop(null);
    const jumped = controller.jumpToNote('n5');
    expect(jumped).toBe(true);
    expect(controller.activeNote?.id).toBe('n5');

    // Subsequent redundant setNoteLoop(null) (from useEffect) does NOT wipe cursor to n1
    controller.setNoteLoop(null);
    expect(controller.activeNote?.id).toBe('n5');

    controller.dispose();
  });

  it('allows holding inside loop to clear loop and jump to held note', () => {
    const controller = new PracticeController({
      timeline,
      audioEngine,
      settings: { mode: 'wait-for-me' },
    });

    controller.setNoteLoop({ startNoteId: 'n2', endNoteId: 'n4' });
    expect(controller.activeNote?.id).toBe('n2');

    // Holding note n3 inside loop: range is cleared to null synchronously before jumpToNote
    controller.setNoteLoop(null);
    const jumped = controller.jumpToNote('n3');
    expect(jumped).toBe(true);
    expect(controller.activeNote?.id).toBe('n3');

    // Subsequent redundant setNoteLoop(null) does NOT wipe cursor to n1
    controller.setNoteLoop(null);
    expect(controller.activeNote?.id).toBe('n3');

    controller.dispose();
  });
});
