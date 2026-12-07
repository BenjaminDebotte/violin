import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useNoteGestures,
  TAP_MAX_DURATION_MS,
  TAP_MAX_MOVEMENT_PX,
  LONG_PRESS_MS,
  HOLD_PROGRESS_START_MS,
} from '../../src/hooks/useNoteGestures';

if (typeof globalThis.PointerEvent === 'undefined') {
  class MockPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
      this.pointerType = params.pointerType ?? 'mouse';
    }
  }
  // @ts-expect-error mock PointerEvent in jsdom
  globalThis.PointerEvent = MockPointerEvent;
}

describe('useNoteGestures', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('exports expected named constants', () => {
    expect(TAP_MAX_DURATION_MS).toBe(400);
    expect(TAP_MAX_MOVEMENT_PX).toBe(10);
    expect(LONG_PRESS_MS).toBe(2000);
    expect(HOLD_PROGRESS_START_MS).toBe(300);
  });

  it('fires onNoteTap when released within 400 ms and moved < 10 px', () => {
    const onNoteTap = vi.fn();
    const onEmptyScoreTap = vi.fn();
    const onNoteHold = vi.fn();

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: true,
        findNoteIdAtPoint: () => 'note-1',
        onNoteTap,
        onEmptyScoreTap,
        onNoteHold,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    // Pointer down at (100, 100)
    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
    });

    // Advance 150 ms (< 400 ms) and move 3 px (< 10 px)
    act(() => {
      vi.advanceTimersByTime(150);
      target.dispatchEvent(
        new PointerEvent('pointermove', { pointerId: 1, clientX: 102, clientY: 102 }),
      );
    });

    // Pointer up
    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 102, clientY: 102 }),
      );
    });

    expect(onNoteTap).toHaveBeenCalledWith('note-1', { clientX: 102, clientY: 102 });
    expect(onNoteHold).not.toHaveBeenCalled();
    expect(onEmptyScoreTap).not.toHaveBeenCalled();
  });

  it('fires onEmptyScoreTap when tap is released within 400 ms but no note was hit', () => {
    const onNoteTap = vi.fn();
    const onEmptyScoreTap = vi.fn();

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: true,
        findNoteIdAtPoint: () => null,
        onNoteTap,
        onEmptyScoreTap,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
      vi.advanceTimersByTime(100);
      target.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 100, clientY: 100 }),
      );
    });

    expect(onEmptyScoreTap).toHaveBeenCalledWith({ clientX: 100, clientY: 100 });
    expect(onNoteTap).not.toHaveBeenCalled();
  });

  it('fires onNoteHold at 2000 ms without waiting for pointerup, vibrates, and suppresses subsequent tap', () => {
    const onNoteTap = vi.fn();
    const onNoteHold = vi.fn();
    const onHoldProgress = vi.fn();
    const vibrateMock = vi.fn();
    navigator.vibrate = vibrateMock;

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: true,
        findNoteIdAtPoint: () => 'note-1',
        onNoteTap,
        onNoteHold,
        onHoldProgress,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
    });

    // At 1999 ms, hold has not fired yet
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(onNoteHold).not.toHaveBeenCalled();

    // At 2000 ms, hold fires while pointer is still down!
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onNoteHold).toHaveBeenCalledWith('note-1', { clientX: 100, clientY: 100 });
    expect(vibrateMock).toHaveBeenCalledWith(30);

    // Now finger lifts
    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 100, clientY: 100 }),
      );
    });

    // onNoteTap must NOT be called
    expect(onNoteTap).not.toHaveBeenCalled();
  });

  it('reports hold progress between 300 ms and 2000 ms', () => {
    const onHoldProgress = vi.fn();

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: true,
        findNoteIdAtPoint: () => 'note-1',
        onHoldProgress,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
    });

    // At 200 ms: before 300 ms threshold, progress is 0
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(onHoldProgress).not.toHaveBeenCalled();

    // At 300 ms: progress starts (>= 0)
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(onHoldProgress).toHaveBeenCalled();

    // At 1150 ms (halfway between 300 and 2000): progress is ~0.5
    act(() => {
      vi.advanceTimersByTime(850);
    });
    const lastCall = onHoldProgress.mock.calls[onHoldProgress.mock.calls.length - 1];
    expect(lastCall[0]).toBeCloseTo(0.5, 1);
    expect(lastCall[1]).toBe('note-1');
  });

  it('cancels hold when pointer moves more than 10 px (scroll)', () => {
    const onNoteTap = vi.fn();
    const onNoteHold = vi.fn();
    const onHoldProgress = vi.fn();

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: true,
        findNoteIdAtPoint: () => 'note-1',
        onNoteTap,
        onNoteHold,
        onHoldProgress,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
      vi.advanceTimersByTime(500);
      // Move 15 px (scroll)
      target.dispatchEvent(
        new PointerEvent('pointermove', { pointerId: 1, clientX: 115, clientY: 100 }),
      );
    });

    // Progress reset to 0
    expect(onHoldProgress).toHaveBeenLastCalledWith(0, null);

    // Advance past 2000 ms
    act(() => {
      vi.advanceTimersByTime(2000);
      target.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 115, clientY: 100 }),
      );
    });

    expect(onNoteHold).not.toHaveBeenCalled();
    expect(onNoteTap).not.toHaveBeenCalled();
  });

  it('does nothing when released between 400 ms and 2000 ms (neither tap nor hold)', () => {
    const onNoteTap = vi.fn();
    const onNoteHold = vi.fn();

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: true,
        findNoteIdAtPoint: () => 'note-1',
        onNoteTap,
        onNoteHold,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
      vi.advanceTimersByTime(800); // 800 ms: > 400 ms, < 2000 ms
      target.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 100, clientY: 100 }),
      );
    });

    expect(onNoteTap).not.toHaveBeenCalled();
    expect(onNoteHold).not.toHaveBeenCalled();
  });

  it('pointercancel cancels the hold and resets progress', () => {
    const onNoteHold = vi.fn();
    const onHoldProgress = vi.fn();

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: true,
        findNoteIdAtPoint: () => 'note-1',
        onNoteHold,
        onHoldProgress,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
      vi.advanceTimersByTime(500);
      target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }));
      vi.advanceTimersByTime(2000);
    });

    expect(onHoldProgress).toHaveBeenLastCalledWith(0, null);
    expect(onNoteHold).not.toHaveBeenCalled();
  });

  it('ignores all gestures when enabled is false (Play-Along)', () => {
    const onNoteTap = vi.fn();
    const onNoteHold = vi.fn();

    const { result } = renderHook(() =>
      useNoteGestures({
        enabled: false,
        findNoteIdAtPoint: () => 'note-1',
        onNoteTap,
        onNoteHold,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
      vi.advanceTimersByTime(100);
      target.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 100, clientY: 100 }),
      );
    });

    expect(onNoteTap).not.toHaveBeenCalled();
    expect(onNoteHold).not.toHaveBeenCalled();
  });

  it('clears timers, marks cancelled, and resets progress when enabled flips to false mid-gesture', () => {
    const onNoteHold = vi.fn();
    const onHoldProgress = vi.fn();

    let enabled = true;
    const { result, rerender } = renderHook(() =>
      useNoteGestures({
        enabled,
        findNoteIdAtPoint: () => 'note-1',
        onNoteHold,
        onHoldProgress,
      }),
    );

    const target = document.createElement('div');
    result.current.attach(target);

    act(() => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }),
      );
      vi.advanceTimersByTime(500);
    });

    expect(onHoldProgress).toHaveBeenCalledWith(expect.any(Number), 'note-1');

    // Flip enabled to false mid-gesture (e.g. user toggled to Play-Along)
    enabled = false;
    rerender();

    expect(onHoldProgress).toHaveBeenLastCalledWith(0, null);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(onNoteHold).not.toHaveBeenCalled();
  });
});
