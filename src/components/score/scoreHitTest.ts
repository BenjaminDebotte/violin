import type { PlayableNote } from '../../types/music';

export const NOTE_SNAP_RADIUS_PX = 28;

export interface HitTestResult {
  readonly note: PlayableNote;
  readonly element: Element;
  readonly centre: { readonly x: number; readonly y: number };
  readonly distance: number;
}

/**
 * Finds the nearest solo violin note in container within snapRadiusPx (default: 28 px)
 * of the client point { clientX, clientY }.
 *
 * Rules:
 * - Only notes from soloNotes with pitch !== null (rests ignored).
 * - Tied continuations resolve to the head note.
 * - Non-solo instruments ignored.
 * - If multiple notes are within snapRadiusPx, returns the closest.
 */
export function hitTestSoloNote(
  point: { readonly clientX: number; readonly clientY: number },
  container: Element,
  soloNotes: readonly PlayableNote[],
  snapRadiusPx = NOTE_SNAP_RADIUS_PX,
): HitTestResult | null {
  const noteMap = new Map<string, PlayableNote>();
  for (const note of soloNotes) {
    if (note.pitch === null || note.pitch.midiNumber == null) {
      continue;
    }
    noteMap.set(note.id, note);
    for (const tiedId of note.tiedNoteIds) {
      noteMap.set(tiedId, note);
    }
  }

  const elements = container.querySelectorAll('[data-note-id]');
  let best: HitTestResult | null = null;
  let minDistance = snapRadiusPx;

  elements.forEach((el) => {
    const id = el.getAttribute('data-note-id');
    if (!id) return;
    const note = noteMap.get(id);
    if (!note) return;

    const notehead = el.querySelector('.vf-notehead') ?? el;
    const rect = notehead.getBoundingClientRect();

    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.hypot(point.clientX - cx, point.clientY - cy);

    if (dist <= minDistance) {
      minDistance = dist;
      best = {
        note,
        element: el,
        centre: { x: cx, y: cy },
        distance: dist,
      };
    }
  });

  return best;
}

export function findNearestSoloNote(
  point: { readonly clientX: number; readonly clientY: number },
  container: Element,
  soloNotes: readonly PlayableNote[],
  snapRadiusPx = NOTE_SNAP_RADIUS_PX,
): PlayableNote | null {
  return hitTestSoloNote(point, container, soloNotes, snapRadiusPx)?.note ?? null;
}
