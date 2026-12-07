import { useEffect, useRef, useCallback } from 'react';

export const TAP_MAX_DURATION_MS = 400;
export const TAP_MAX_MOVEMENT_PX = 10;
export const LONG_PRESS_MS = 2000;
export const HOLD_PROGRESS_START_MS = 300;
export const PROGRESS_TICK_INTERVAL_MS = 50;
export const HOLD_VIBRATION_DURATION_MS = 30;

export interface UseNoteGesturesOptions {
  readonly enabled?: boolean;
  readonly findNoteIdAtPoint: (point: { readonly clientX: number; readonly clientY: number }) => string | null;
  readonly onNoteTap?: (noteId: string, point: { readonly clientX: number; readonly clientY: number }) => void;
  readonly onEmptyScoreTap?: (point: { readonly clientX: number; readonly clientY: number }) => void;
  readonly onNoteHold?: (noteId: string, point: { readonly clientX: number; readonly clientY: number }) => void;
  readonly onHoldProgress?: (progress: number, noteId: string | null) => void;
}

export function useNoteGestures({
  enabled = true,
  findNoteIdAtPoint,
  onNoteTap,
  onEmptyScoreTap,
  onNoteHold,
  onHoldProgress,
}: UseNoteGesturesOptions) {
  const optionsRef = useRef({
    enabled,
    findNoteIdAtPoint,
    onNoteTap,
    onEmptyScoreTap,
    onNoteHold,
    onHoldProgress,
  });
  optionsRef.current = {
    enabled,
    findNoteIdAtPoint,
    onNoteTap,
    onEmptyScoreTap,
    onNoteHold,
    onHoldProgress,
  };

  const gestureStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    targetNoteId: string | null;
    holdFired: boolean;
    cancelled: boolean;
    progressTimer: ReturnType<typeof setInterval> | null;
    holdTimer: ReturnType<typeof setTimeout> | null;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    targetNoteId: null,
    holdFired: false,
    cancelled: false,
    progressTimer: null,
    holdTimer: null,
  });

  const clearTimers = useCallback(() => {
    const s = gestureStateRef.current;
    if (s.progressTimer !== null) {
      clearInterval(s.progressTimer);
      s.progressTimer = null;
    }
    if (s.holdTimer !== null) {
      clearTimeout(s.holdTimer);
      s.holdTimer = null;
    }
  }, []);

  const handlePointerDown = useCallback((e: PointerEvent) => {
    const opts = optionsRef.current;
    if (!opts.enabled) return;
    if ((e.button ?? 0) !== 0) return;

    clearTimers();

    const startX = e.clientX;
    const startY = e.clientY;
    const startTime = Date.now();
    const targetNoteId = opts.findNoteIdAtPoint({ clientX: startX, clientY: startY });

    const s = gestureStateRef.current;
    s.pointerId = e.pointerId;
    s.startX = startX;
    s.startY = startY;
    s.startTime = startTime;
    s.targetNoteId = targetNoteId;
    s.holdFired = false;
    s.cancelled = false;

    // Progress updates interval
    s.progressTimer = setInterval(() => {
      const now = Date.now();
      const elapsed = now - s.startTime;
      if (elapsed >= HOLD_PROGRESS_START_MS) {
        const progress = Math.min(
          1,
          (elapsed - HOLD_PROGRESS_START_MS) / (LONG_PRESS_MS - HOLD_PROGRESS_START_MS),
        );
        optionsRef.current.onHoldProgress?.(progress, s.targetNoteId);
      }
    }, PROGRESS_TICK_INTERVAL_MS);

    // Hold timer
    s.holdTimer = setTimeout(() => {
      if (s.cancelled || s.holdFired) return;
      s.holdFired = true;
      clearTimers();
      optionsRef.current.onHoldProgress?.(1, s.targetNoteId);

      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(HOLD_VIBRATION_DURATION_MS);
        }
      } catch {
        /* Ignore vibration errors */
      }

      if (s.targetNoteId) {
        optionsRef.current.onNoteHold?.(s.targetNoteId, { clientX: s.startX, clientY: s.startY });
      }
    }, LONG_PRESS_MS);
  }, [clearTimers]);

  const handlePointerMove = useCallback((e: PointerEvent) => {
    const s = gestureStateRef.current;
    if (s.pointerId !== e.pointerId || s.cancelled) return;

    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (Math.hypot(dx, dy) > TAP_MAX_MOVEMENT_PX) {
      s.cancelled = true;
      clearTimers();
      optionsRef.current.onHoldProgress?.(0, null);
    }
  }, [clearTimers]);

  const handlePointerUp = useCallback((e: PointerEvent) => {
    const s = gestureStateRef.current;
    if (s.pointerId !== e.pointerId) return;

    clearTimers();
    optionsRef.current.onHoldProgress?.(0, null);
    s.pointerId = null;

    if (s.holdFired || s.cancelled) {
      return;
    }

    const duration = Date.now() - s.startTime;
    if (duration < TAP_MAX_DURATION_MS) {
      if (s.targetNoteId) {
        optionsRef.current.onNoteTap?.(s.targetNoteId, { clientX: e.clientX, clientY: e.clientY });
      } else {
        optionsRef.current.onEmptyScoreTap?.({ clientX: e.clientX, clientY: e.clientY });
      }
    }
  }, [clearTimers]);

  const handlePointerCancel = useCallback((e: PointerEvent) => {
    const s = gestureStateRef.current;
    if (s.pointerId !== e.pointerId) return;

    clearTimers();
    s.cancelled = true;
    s.pointerId = null;
    optionsRef.current.onHoldProgress?.(0, null);
  }, [clearTimers]);

  const handleContextMenu = useCallback((e: Event) => {
    if (optionsRef.current.enabled) {
      e.preventDefault();
    }
  }, []);

  const attach = useCallback(
    (element: HTMLElement | null) => {
      if (!element) return () => {};

      element.addEventListener('pointerdown', handlePointerDown);
      element.addEventListener('pointermove', handlePointerMove);
      element.addEventListener('pointerup', handlePointerUp);
      element.addEventListener('pointercancel', handlePointerCancel);
      element.addEventListener('contextmenu', handleContextMenu);

      return () => {
        element.removeEventListener('pointerdown', handlePointerDown);
        element.removeEventListener('pointermove', handlePointerMove);
        element.removeEventListener('pointerup', handlePointerUp);
        element.removeEventListener('pointercancel', handlePointerCancel);
        element.removeEventListener('contextmenu', handleContextMenu);
        clearTimers();
      };
    },
    [handlePointerDown, handlePointerMove, handlePointerUp, handlePointerCancel, handleContextMenu, clearTimers],
  );

  useEffect(() => {
    if (!enabled) {
      clearTimers();
      const s = gestureStateRef.current;
      s.cancelled = true;
      s.pointerId = null;
      optionsRef.current.onHoldProgress?.(0, null);
    }
  }, [enabled, clearTimers]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  return {
    attach,
  };
}
