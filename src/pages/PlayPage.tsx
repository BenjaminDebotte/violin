import { useState, useRef, useEffect } from 'react';
import { ChevronLeft, Play, Pause, Square, SlidersHorizontal, Repeat, FileText, AlignJustify } from 'lucide-react';
import { type StoredScore } from '../modules/score-engine/scoreStore';
import { ScoreViewport } from '../components/ScoreViewport';
import { MixerPanel } from '../components/MixerPanel';
import { FeedbackPanel } from '../components/play/FeedbackPanel';
import { MicErrorBanner, MicPill } from '../components/play/MicStatus';
import type { MicSessionManager } from '../modules/pitch-detection/micSessionManager';
import { Segmented, Sheet } from '../components/ui';
import { useNoteName } from '../modules/notation/NotationContext';
import type { PracticeControllerState } from '../modules/practice-coach/practiceController';
import type { NoteLoopState } from '../modules/practice-coach/noteLoop';
import type {
  IntonationStrictness,
  MixerSettings,
  PitchSample,
  PlayableNote,
  PracticeMode,
} from '../types/music';

export interface PlayPageProps {
  readonly title: string;
  readonly subtitle: string;
  readonly idleHint: string;
  readonly currentScore: StoredScore;
  readonly totalMeasures: number;
  readonly controllerState: PracticeControllerState;
  readonly practiceMode: PracticeMode;
  readonly onPracticeModeChange: (mode: PracticeMode) => void;
  readonly viewMode: 'page' | 'ribbon';
  readonly onViewModeChange: (mode: 'page' | 'ribbon') => void;
  readonly onStartPractice: () => void;
  readonly onPausePractice: () => void;
  readonly onResumePractice: () => void;
  readonly onStopPractice: () => void;
  readonly onClose: () => void;
  readonly onSimulateInTuneNote: () => void;
  readonly showSimulate: boolean;
  readonly onToggleDrone: () => void;
  readonly mixer: MixerSettings;
  readonly onMixerChange: (mixer: MixerSettings) => void;
  readonly tempoScale: number;
  readonly onTempoScaleChange: (scale: number) => void;
  readonly countInBars: 1 | 2;
  readonly onCountInBarsChange: (bars: 1 | 2) => void;
  readonly strictness: IntonationStrictness;
  readonly onStrictnessChange: (s: IntonationStrictness) => void;
  readonly toleranceCents: number;
  readonly referenceA4Hz: number;
  readonly livePitch: PitchSample | null;
  readonly barMidis?: readonly number[];
  readonly noteLabels?: Readonly<Record<string, string>>;
  readonly barsInPlay?: readonly number[];
  readonly soloNotes?: readonly PlayableNote[];
  readonly noteLoopState?: NoteLoopState;
  readonly onNoteTap?: (noteId: string) => void;
  readonly onEmptyScoreTap?: () => void;
  readonly onNoteHold?: (noteId: string) => void;
  readonly onOutsideTap?: () => void;
  /** Lets the play screen show that the microphone is live and how loud it hears you. */
  readonly micManager?: MicSessionManager;
  readonly onRetryMic?: () => void;
}

const ICON_BTN =
  'h-11 w-11 shrink-0 rounded-full flex flex-col items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-default';

/**
 * Focused play screen. Top: where you are (title, bar tapes). Middle: the score plate with
 * the rosin playhead. Below it the glanceable feedback panel. Bottom, in the thumb zone:
 * mode switch and one big Start / Pause button.
 */
export function PlayPage(props: PlayPageProps) {
  const {
    title,
    subtitle,
    idleHint,
    currentScore,
    totalMeasures,
    controllerState,
    practiceMode,
    onPracticeModeChange,
    viewMode,
    onViewModeChange,
    onStartPractice,
    onPausePractice,
    onResumePractice,
    onStopPractice,
    onClose,
    tempoScale,
    noteLoopState,
    onNoteTap,
    onEmptyScoreTap,
    onNoteHold,
    onOutsideTap,
    soloNotes,
    barsInPlay,
  } = props;
  const noteName = useNoteName();
  const [openSheet, setOpenSheet] = useState<'options' | null>(null);
  const scoreCardRef = useRef<HTMLElement>(null);

  // Outside tap to cancel armed loop state
  useEffect(() => {
    if (noteLoopState?.status !== 'armed' || !onOutsideTap) return;

    const handleDocPointerDown = (e: PointerEvent) => {
      const scoreCard = scoreCardRef.current;
      if (scoreCard && scoreCard.contains(e.target as Node)) {
        return;
      }
      onOutsideTap();
    };

    document.addEventListener('pointerdown', handleDocPointerDown, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', handleDocPointerDown, { capture: true });
    };
  }, [noteLoopState?.status, onOutsideTap]);

  const bars = barsInPlay ?? Array.from({ length: totalMeasures }, (_, i) => i + 1);
  const firstBar = bars[0] ?? 1;
  const lastBar = bars[bars.length - 1] ?? Math.max(totalMeasures, 1);
  const current = controllerState.currentMeasureNumber;
  const hasStarted = controllerState.isRunning;
  const barsCount = Math.max(1, lastBar - firstBar + 1);
  const completionPct = controllerState.sessionSummary
    ? 100
    : hasStarted
      ? Math.min(100, Math.max(0, Math.round(((current - firstBar) / barsCount) * 100)))
      : 0;

  return (
    <div
      className="flex flex-col w-full max-w-[1200px] mx-auto px-3 lg:px-6 pt-[max(0.5rem,var(--safe-top))] pb-[max(0.75rem,var(--safe-bottom))] gap-2 h-dvh overflow-hidden"
      data-testid="play-page"
    >
      {/* Where am I */}
      <header className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close practice"
          className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center cursor-pointer"
          style={{ color: 'var(--ink)' }}
        >
          <ChevronLeft className="w-7 h-7" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-[18px] font-extrabold leading-tight truncate">{title}</h1>
          <p className="text-[14px] leading-tight truncate" style={{ color: 'var(--ink-2)' }}>
            {subtitle}
          </p>
        </div>
        {noteLoopState?.range && (
          <div
            className="min-h-8 px-2.5 rounded-full inline-flex items-center gap-1 text-[13px] font-bold tabular shrink-0"
            style={{
              backgroundColor: 'var(--rosin-soft)',
              color: 'var(--ink)',
              border: '1px solid var(--rule)',
            }}
            aria-label={`Loop pass ${controllerState.loopCount + 1}`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Pass {controllerState.loopCount + 1}</span>
          </div>
        )}
      </header>

      <div className="play-layout flex-1 min-h-0">
        {/* Bar tapes: one strip per bar in play, filled as you pass them */}
        <div className="play-tapes flex items-center gap-2 px-1" aria-label={`Bar ${current}, playing bars ${firstBar} to ${lastBar}`} role="img">
          <div className="flex-1 flex gap-[3px]">
            {bars.map((bar) => {
              const done = hasStarted ? bar < current : false;
              const isCurrent = hasStarted && bar === current;
              return (
                <span
                  key={bar}
                  className="h-2 flex-1 rounded-full"
                  style={{
                    backgroundColor: isCurrent ? 'var(--rosin)' : done ? 'var(--ebony)' : 'var(--rule)',
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Score plate */}
        <section
          ref={scoreCardRef}
          aria-label="Score"
          className="play-score relative rounded-[22px] overflow-hidden flex flex-col min-h-0"
          style={{ backgroundColor: 'var(--plate)', boxShadow: '0 1px 0 var(--rule), 0 8px 24px rgb(34 29 25 / 0.06)' }}
        >
          {noteLoopState?.status === 'armed' && (
            <div
              role="status"
              aria-live="polite"
              className="absolute top-2 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-full text-[13px] font-bold shadow-md flex items-center gap-1.5 pointer-events-none"
              style={{
                backgroundColor: 'var(--rosin)',
                color: 'var(--ink)',
                border: '1px solid var(--rosin-deep)',
              }}
            >
              Loop start set. Tap the end note.
            </div>
          )}
          <div className="absolute left-2 top-2 z-10">
            <MicPill
              isRunning={controllerState.isRunning}
              isPaused={controllerState.isPaused}
              hasError={controllerState.micError !== null}
              micManager={props.micManager}
            />
          </div>
          <div
            data-testid="score-completion"
            className="absolute left-1/2 -translate-x-1/2 top-2 z-10 h-8 px-2.5 text-[12px] font-bold rounded-full flex items-center justify-center tabular pointer-events-none"
            style={{
              backgroundColor: 'var(--plate-2)',
              border: '1px solid var(--rule)',
              color: 'var(--ink)',
            }}
            aria-label={`Score completion: ${completionPct}%`}
          >
            {completionPct}%
          </div>
          <div className="absolute right-2 top-2 z-10 flex rounded-full p-0.5" role="radiogroup" aria-label="Score layout" style={{ backgroundColor: 'var(--plate-2)', border: '1px solid var(--rule)' }}>
            {([
              { mode: 'ribbon', label: 'Single line', Icon: AlignJustify },
              { mode: 'page', label: 'Full page', Icon: FileText },
            ] as const).map(({ mode, label, Icon }) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={viewMode === mode}
                aria-label={label}
                onClick={() => onViewModeChange(mode)}
                className="h-11 w-11 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: viewMode === mode ? 'var(--ebony)' : 'transparent',
                  color: viewMode === mode ? 'var(--bone)' : 'var(--ink-2)',
                }}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            ))}
          </div>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-2 pt-11">
            <ScoreViewport
              xmlContent={currentScore.xmlContent}
              viewMode={viewMode}
              cursorStepIndex={controllerState.cursorStepIndex}
              activeNoteId={controllerState.activeNote?.id ?? null}
              zoom={viewMode === 'ribbon' ? 1.1 : 1}
              noteLabels={props.noteLabels}
              onNoteTap={onNoteTap}
              onEmptyScoreTap={onEmptyScoreTap}
              onNoteHold={onNoteHold}
              noteLoopState={noteLoopState}
              soloNotes={soloNotes}
              gesturesEnabled={practiceMode === 'wait-for-me'}
            />
          </div>
        </section>

        {controllerState.micError && <MicErrorBanner error={controllerState.micError} onRetry={props.onRetryMic} />}

        <FeedbackPanel
          controllerState={controllerState}
          practiceMode={practiceMode}
          livePitch={props.livePitch}
          referenceA4Hz={props.referenceA4Hz}
          toleranceCents={props.toleranceCents}
          idleHint={idleHint}
          droneActive={props.mixer.droneActive}
          onToggleDrone={props.onToggleDrone}
          showSimulate={props.showSimulate}
          onSimulateInTuneNote={props.onSimulateInTuneNote}
          barMidis={props.barMidis}
        />

        {/* Thumb zone: single compact row with mode toggle and controls */}
        <footer className="play-dock flex items-center justify-between gap-2" aria-label="Practice controls">
          <div
            role="radiogroup"
            aria-label="Practice mode"
            className="flex p-0.5 rounded-full shrink-0"
            style={{ backgroundColor: '#e8e9e2' }}
          >
            {[
              { value: 'wait-for-me', label: 'Wait for me', shortLabel: 'Wait' },
              { value: 'play-along', label: 'Play along', shortLabel: 'Along' },
            ].map((opt) => {
              const selected = opt.value === practiceMode;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={opt.label}
                  onClick={() => onPracticeModeChange(opt.value as PracticeMode)}
                  className="h-11 px-2.5 sm:px-3 rounded-full text-[13px] sm:text-[14px] cursor-pointer transition-colors"
                  style={{
                    backgroundColor: selected ? 'var(--plate)' : 'transparent',
                    color: selected ? 'var(--ink)' : 'var(--ink-2)',
                    fontWeight: selected ? 800 : 600,
                    boxShadow: selected ? '0 1px 2px rgb(34 29 25 / 0.12)' : 'none',
                  }}
                >
                  <span className="hidden sm:inline">{opt.label}</span>
                  <span className="sm:hidden">{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-1 justify-end min-w-0">
            <button
              type="button"
              onClick={onStopPractice}
              disabled={!controllerState.isRunning}
              aria-label="Stop and Reset Practice"
              className={ICON_BTN}
              style={{ backgroundColor: 'var(--plate)', color: 'var(--ink)', border: '1px solid var(--rule)' }}
            >
              <Square className="w-4 h-4 fill-current" />
            </button>

            {!controllerState.isRunning ? (
              <button
                type="button"
                onClick={onStartPractice}
                aria-label="Start Practice"
                className="flex-1 max-w-[130px] h-11 px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-[15px] font-extrabold cursor-pointer active:translate-y-px"
                style={{ backgroundColor: 'var(--rosin)', color: 'var(--ink)', boxShadow: 'inset 0 -2px 0 rgb(34 29 25 / 0.18)' }}
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Start</span>
              </button>
            ) : controllerState.isPaused ? (
              <button
                type="button"
                onClick={onResumePractice}
                aria-label="Resume Practice"
                className="flex-1 max-w-[130px] h-11 px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-[15px] font-extrabold cursor-pointer"
                style={{ backgroundColor: 'var(--rosin)', color: 'var(--ink)', boxShadow: 'inset 0 -2px 0 rgb(34 29 25 / 0.18)' }}
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Resume</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onPausePractice}
                aria-label="Pause Practice"
                className="flex-1 max-w-[130px] h-11 px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-[15px] font-extrabold cursor-pointer"
                style={{ backgroundColor: 'var(--ebony)', color: 'var(--bone)' }}
              >
                <Pause className="w-5 h-5 fill-current" />
                <span>Pause</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setOpenSheet('options')}
              aria-label="Practice options"
              aria-haspopup="dialog"
              className={ICON_BTN}
              style={{ backgroundColor: 'var(--plate)', color: 'var(--ink)', border: '1px solid var(--rule)' }}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="text-[10px] font-bold tabular leading-none mt-0.5">{Math.round(tempoScale * 100)}%</span>
            </button>
          </div>
        </footer>
      </div>

      {openSheet === 'options' && (
        <Sheet label="Practice options" title="Practice options" onClose={() => setOpenSheet(null)} closeLabel="Close practice options">
          <div className="space-y-5">
            <div className="space-y-2">
              <h3 className="text-[15px] font-bold">How strict is “in tune”?</h3>
              <Segmented<IntonationStrictness>
                label="Intonation strictness"
                value={props.strictness}
                onChange={props.onStrictnessChange}
                options={[
                  { value: 'easy', label: 'Easy', ariaLabel: 'Easy ±25¢' },
                  { value: 'medium', label: 'Medium', ariaLabel: 'Medium ±15¢' },
                  { value: 'strict', label: 'Strict', ariaLabel: 'Strict ±8¢' },
                ]}
              />
              <p className="text-[14px]" style={{ color: 'var(--ink-2)' }}>
                {props.strictness === 'custom'
                  ? `Custom window of ±${props.toleranceCents} cents, set in Me. `
                  : `A note counts as in tune within ±${props.toleranceCents} cents. `}
                Tuned to A = {props.referenceA4Hz} Hz. Change the tuning in Me.
              </p>
            </div>
            <MixerPanel
              mixer={props.mixer}
              onMixerChange={props.onMixerChange}
              tempoScale={tempoScale}
              onTempoScaleChange={props.onTempoScaleChange}
              countInBars={props.countInBars}
              onCountInBarsChange={props.onCountInBarsChange}
              droneTargetNoteName={controllerState.activeNote?.pitch ? noteName(controllerState.activeNote.pitch.label) : null}
              onToggleDrone={props.onToggleDrone}
            />
          </div>
        </Sheet>
      )}
    </div>
  );
}
