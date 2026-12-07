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

function setup(opts: { enabled?: boolean; findNoteId?: () => string | null } = {}) {
  const handlers = {
    onNoteTap: vi.fn(),
    onEmptyScoreTap: vi.fn(),
    onNoteHold: vi.fn(),
    onHoldProgress: vi.fn(),
  };
  let enabled = opts.enabled ?? true;
  const hook = renderHook(() =>
    useNoteGestures({
      enabled,
      findNoteIdAtPoint: opts.findNoteId ?? (() => 'note-1'),
      ...handlers,
    }),
  );
  const target = document.createElement('div');
  hook.result.current.attach(target);

  const dispatch = (type: string, clientX = 100, clientY = 100) =>
    act(() => {
      target.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, clientY, button: 0 }));
    });

  return {
    handlers,
    down: (x = 100, y = 100) => dispatch('pointerdown', x, y),
    move: (x = 100, y = 100) => dispatch('pointermove', x, y),
    up: (x = 100, y = 100) => dispatch('pointerup', x, y),
    cancel: () => dispatch('pointercancel'),
    advance: (ms: number) => act(() => vi.advanceTimersByTime(ms)),
    setEnabled: (val: boolean) => {
      enabled = val;
      hook.rerender();
    },
  };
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
    const { handlers, down, move, up, advance } = setup();
    down(100, 100);
    advance(150);
    move(102, 102);
    up(102, 102);

    expect(handlers.onNoteTap).toHaveBeenCalledWith('note-1', { clientX: 102, clientY: 102 });
    expect(handlers.onNoteHold).not.toHaveBeenCalled();
    expect(handlers.onEmptyScoreTap).not.toHaveBeenCalled();
  });

  it('fires onEmptyScoreTap when tap is released within 400 ms but no note was hit', () => {
    const { handlers, down, up, advance } = setup({ findNoteId: () => null });
    down();
    advance(100);
    up();

    expect(handlers.onEmptyScoreTap).toHaveBeenCalledWith({ clientX: 100, clientY: 100 });
    expect(handlers.onNoteTap).not.toHaveBeenCalled();
  });

  it('fires onNoteHold at 2000 ms but not at 1999 ms, vibrates, and suppresses subsequent tap', () => {
    const vibrateMock = vi.fn();
    navigator.vibrate = vibrateMock;
    const { handlers, down, up, advance } = setup();

    down();
    advance(1999);
    expect(handlers.onNoteHold).not.toHaveBeenCalled();

    advance(1);
    expect(handlers.onNoteHold).toHaveBeenCalledWith('note-1', { clientX: 100, clientY: 100 });
    expect(vibrateMock).toHaveBeenCalledWith(30);

    up();
    expect(handlers.onNoteTap).not.toHaveBeenCalled();
  });

  it('reports hold progress between 300 ms and 2000 ms', () => {
    const { handlers, down, advance } = setup();
    down();
    advance(200);
    expect(handlers.onHoldProgress).not.toHaveBeenCalled();
    advance(100);
    expect(handlers.onHoldProgress).toHaveBeenCalled();
    advance(850);
    const calls = handlers.onHoldProgress.mock.calls;
    expect(calls[calls.length - 1][0]).toBeCloseTo(0.5, 1);
    expect(calls[calls.length - 1][1]).toBe('note-1');
  });

  it('cancels hold when pointer moves more than 10 px (scroll)', () => {
    const { handlers, down, move, up, advance } = setup();
    down(100, 100);
    advance(500);
    move(115, 100);

    expect(handlers.onHoldProgress).toHaveBeenLastCalledWith(0, null);
    advance(2000);
    up(115, 100);
    expect(handlers.onNoteHold).not.toHaveBeenCalled();
    expect(handlers.onNoteTap).not.toHaveBeenCalled();
  });

  it('does nothing when released between 400 ms and 2000 ms (neither tap nor hold)', () => {
    const { handlers, down, up, advance } = setup();
    down();
    advance(800);
    up();
    expect(handlers.onNoteTap).not.toHaveBeenCalled();
    expect(handlers.onNoteHold).not.toHaveBeenCalled();
  });

  it('pointercancel cancels the hold and resets progress', () => {
    const { handlers, down, cancel, advance } = setup();
    down();
    advance(500);
    cancel();
    advance(2000);
    expect(handlers.onHoldProgress).toHaveBeenLastCalledWith(0, null);
    expect(handlers.onNoteHold).not.toHaveBeenCalled();
  });

  it('ignores all gestures when enabled is false (Play-Along)', () => {
    const { handlers, down, up, advance } = setup({ enabled: false });
    down();
    advance(100);
    up();
    expect(handlers.onNoteTap).not.toHaveBeenCalled();
    expect(handlers.onNoteHold).not.toHaveBeenCalled();
  });

  it('clears timers, marks cancelled, and resets progress when enabled flips to false mid-gesture', () => {
    const { handlers, down, advance, setEnabled } = setup();
    down();
    advance(500);
    expect(handlers.onHoldProgress).toHaveBeenCalledWith(expect.any(Number), 'note-1');

    setEnabled(false);
    expect(handlers.onHoldProgress).toHaveBeenLastCalledWith(0, null);
    advance(2000);
    expect(handlers.onNoteHold).not.toHaveBeenCalled();
  });
});
