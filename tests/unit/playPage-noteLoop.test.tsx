import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayPage, type PlayPageProps } from '../../src/pages/PlayPage';
import type { PracticeControllerState } from '../../src/modules/practice-coach/practiceController';
import type { PlayableNote, NoteLoopRange } from '../../src/types/music';
import type { NoteLoopState } from '../../src/modules/practice-coach/noteLoop';

const soloNote: PlayableNote = {
  id: 'n1',
  measureNumber: 1,
  partIndex: 0,
  isSolo: true,
  pitch: {
    step: 'A',
    alter: 0,
    octave: 4,
    midiNumber: 69,
    label: 'A4',
    frequencyHz440: 440,
  },
  startBeat: 0,
  durationBeats: 1,
  startTimeMs: 0,
  durationMs: 500,
  cursorStepIndex: 0,
  tiedNoteIds: [],
};

const defaultControllerState: PracticeControllerState = {
  mode: 'wait-for-me',
  isRunning: false,
  isPaused: false,
  activeNote: soloNote,
  cursorStepIndex: 0,
  currentMeasureNumber: 1,
  holdProgress: 0,
  latestNoteGrade: null,
  sessionSummary: null,
  isDronePlaying: false,
  loopCount: 0,
  loopRange: null,
  noteLoop: null,
  countInBeat: null,
  hint: null,
  micError: null,
  awaitingReattack: false,
};

function defaultProps(overrides: Partial<PlayPageProps> = {}): PlayPageProps {
  return {
    title: 'Twinkle',
    subtitle: '8 bars',
    idleHint: 'Tap Start, then play.',
    currentScore: {
      id: 'twinkle',
      title: 'Twinkle',
      fileName: 'twinkle.musicxml',
      format: 'musicxml',
      isBuiltIn: true,
      xmlContent: '<score-partwise></score-partwise>',
      uploadedAt: Date.now(),
    },
    totalMeasures: 8,
    controllerState: defaultControllerState,
    practiceMode: 'wait-for-me',
    onPracticeModeChange: vi.fn(),
    viewMode: 'page',
    onViewModeChange: vi.fn(),
    onStartPractice: vi.fn(),
    onPausePractice: vi.fn(),
    onResumePractice: vi.fn(),
    onStopPractice: vi.fn(),
    onClose: vi.fn(),
    onSimulateInTuneNote: vi.fn(),
    showSimulate: false,
    onToggleDrone: vi.fn(),
    mixer: {
      soloVolume: 1,
      soloMuted: false,
      accompanimentVolume: 0.8,
      accompanimentMuted: false,
      metronomeVolume: 0.6,
      metronomeMuted: false,
      droneActive: false,
    },
    onMixerChange: vi.fn(),
    tempoScale: 1.0,
    onTempoScaleChange: vi.fn(),
    countInBars: 1,
    onCountInBarsChange: vi.fn(),
    strictness: 'medium',
    onStrictnessChange: vi.fn(),
    toleranceCents: 15,
    referenceA4Hz: 440,
    livePitch: null,
    barsInPlay: [1, 2, 3, 4, 5, 6, 7, 8],
    soloNotes: [soloNote],
    noteLoopState: {
      status: 'idle',
      range: null,
      armedNoteId: null,
      cursorJumpNoteId: null,
    },
    ...overrides,
  };
}

describe('PlayPage Note Loop UI', () => {
  it('does NOT render the legacy "Loop bars" button', () => {
    render(<PlayPage {...defaultProps()} />);
    expect(screen.queryByRole('button', { name: /loop bars/i })).toBeNull();
  });

  it('renders the armed banner when noteLoopState is armed', () => {
    const armedState: NoteLoopState = {
      status: 'armed',
      range: null,
      armedNoteId: 'n1',
      cursorJumpNoteId: null,
    };

    render(<PlayPage {...defaultProps({ noteLoopState: armedState })} />);
    const banner = screen.getByText('Loop start set. Tap the end note.');
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveAttribute('role', 'status');
    expect(banner).toHaveAttribute('aria-live', 'polite');
  });

  it('calls onOutsideTap when tapping outside the score card while armed', () => {
    const onOutsideTap = vi.fn();
    const armedState: NoteLoopState = {
      status: 'armed',
      range: null,
      armedNoteId: 'n1',
      cursorJumpNoteId: null,
    };

    render(
      <PlayPage
        {...defaultProps({
          noteLoopState: armedState,
          onOutsideTap,
        })}
      />,
    );

    // Tap on the close button in header (outside score card)
    const closeBtn = screen.getByRole('button', { name: 'Close practice' });
    fireEvent.pointerDown(closeBtn);

    expect(onOutsideTap).toHaveBeenCalledTimes(1);
  });

  it('does NOT call onOutsideTap when tapping inside the score card while armed', () => {
    const onOutsideTap = vi.fn();
    const armedState: NoteLoopState = {
      status: 'armed',
      range: null,
      armedNoteId: 'n1',
      cursorJumpNoteId: null,
    };

    render(
      <PlayPage
        {...defaultProps({
          noteLoopState: armedState,
          onOutsideTap,
        })}
      />,
    );

    const scoreSection = screen.getByRole('region', { name: 'Score' });
    fireEvent.pointerDown(scoreSection);

    expect(onOutsideTap).not.toHaveBeenCalled();
  });

  it('renders pass count when noteLoop is active', () => {
    const loopSpan: NoteLoopRange = { startNoteId: 'n1', endNoteId: 'n1' };
    const loopingController: PracticeControllerState = {
      ...defaultControllerState,
      noteLoop: loopSpan,
      loopCount: 2,
    };

    render(
      <PlayPage
        {...defaultProps({
          controllerState: loopingController,
          noteLoopState: {
            status: 'looping',
            range: loopSpan,
            armedNoteId: null,
            cursorJumpNoteId: null,
          },
        })}
      />,
    );

    expect(screen.getByText(/Pass 3/i)).toBeInTheDocument();
  });
});
