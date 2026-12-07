import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayPage, type PlayPageProps } from '../../src/pages/PlayPage';
import type { PracticeControllerState } from '../../src/modules/practice-coach/practiceController';
import type { PlayableNote, NoteLoopRange } from '../../src/types/music';
import type { NoteLoopState } from '../../src/modules/practice-coach/noteLoop';

const noop = vi.fn();
const soloNote: PlayableNote = {
  id: 'n1', measureNumber: 1, partIndex: 0, isSolo: true, tiedNoteIds: [], cursorStepIndex: 0,
  pitch: { step: 'A', alter: 0, octave: 4, midiNumber: 69, label: 'A4', frequencyHz440: 440 },
  startBeat: 0, durationBeats: 1, startTimeMs: 0, durationMs: 500,
};

const defaultControllerState: PracticeControllerState = {
  mode: 'wait-for-me', isRunning: false, isPaused: false, activeNote: soloNote, cursorStepIndex: 0,
  currentMeasureNumber: 1, holdProgress: 0, latestNoteGrade: null, sessionSummary: null, isDronePlaying: false,
  loopCount: 0, noteLoop: null, countInBeat: null, hint: null, micError: null, awaitingReattack: false,
};

const armedState: NoteLoopState = {
  status: 'armed', range: null, armedNoteId: 'n1', cursorJumpNoteId: null,
};

const defaultProps = (overrides: Partial<PlayPageProps> = {}): PlayPageProps => ({
  title: 'Twinkle', subtitle: '8 bars', idleHint: 'Tap Start, then play.',
  currentScore: { id: 'twinkle', title: 'Twinkle', fileName: 'twinkle.musicxml', format: 'musicxml', isBuiltIn: true, xmlContent: '<score-partwise/>', uploadedAt: 0 },
  totalMeasures: 8, controllerState: defaultControllerState, practiceMode: 'wait-for-me', viewMode: 'page',
  showSimulate: false, tempoScale: 1, countInBars: 1, strictness: 'medium', toleranceCents: 15, referenceA4Hz: 440,
  livePitch: null, barsInPlay: [1, 2, 3, 4, 5, 6, 7, 8], soloNotes: [soloNote],
  mixer: { soloVolume: 1, soloMuted: false, accompanimentVolume: 0.8, accompanimentMuted: false, metronomeVolume: 0.6, metronomeMuted: false, droneActive: false },
  noteLoopState: { status: 'idle', range: null, armedNoteId: null, cursorJumpNoteId: null },
  onPracticeModeChange: noop, onViewModeChange: noop, onStartPractice: noop, onPausePractice: noop, onResumePractice: noop,
  onStopPractice: noop, onClose: noop, onSimulateInTuneNote: noop, onToggleDrone: noop, onMixerChange: noop,
  onTempoScaleChange: noop, onCountInBarsChange: noop, onStrictnessChange: noop,
  ...overrides,
});

describe('PlayPage Note Loop UI', () => {
  it('does NOT render legacy "Loop bars" button', () => {
    render(<PlayPage {...defaultProps()} />);
    expect(screen.queryByRole('button', { name: /loop bars/i })).toBeNull();
  });

  it('renders armed banner with status live region when noteLoopState is armed', () => {
    render(<PlayPage {...defaultProps({ noteLoopState: armedState })} />);
    const banner = screen.getByText('Loop start set. Tap the end note.');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveAttribute('role', 'status');
    expect(banner).toHaveAttribute('aria-live', 'polite');
  });

  it('calls onOutsideTap when tapping outside score card while armed', () => {
    const onOutsideTap = vi.fn();
    render(<PlayPage {...defaultProps({ noteLoopState: armedState, onOutsideTap })} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Close practice' }));
    expect(onOutsideTap).toHaveBeenCalledTimes(1);
  });

  it('does NOT call onOutsideTap when tapping inside score card while armed', () => {
    const onOutsideTap = vi.fn();
    render(<PlayPage {...defaultProps({ noteLoopState: armedState, onOutsideTap })} />);
    fireEvent.pointerDown(screen.getByRole('region', { name: 'Score' }));
    expect(onOutsideTap).not.toHaveBeenCalled();
  });

  it('renders pass count when noteLoop is active', () => {
    const loopSpan: NoteLoopRange = { startNoteId: 'n1', endNoteId: 'n1' };
    render(
      <PlayPage
        {...defaultProps({
          controllerState: { ...defaultControllerState, noteLoop: loopSpan, loopCount: 2 },
          noteLoopState: { status: 'looping', range: loopSpan, armedNoteId: null, cursorJumpNoteId: null },
        })}
      />,
    );
    expect(screen.getByText(/Pass 3/i)).toBeInTheDocument();
  });
});
