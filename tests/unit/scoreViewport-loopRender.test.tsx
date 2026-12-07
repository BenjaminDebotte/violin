import { describe, it, expect, beforeEach } from 'vitest';
import {
  syncLoopVisuals,
  syncHoldProgress,
} from '../../src/components/score/scoreSvg';
import type { NoteLoopRange } from '../../src/types/music';

function createSvgNoteElement(id: string, x: number, y: number, width = 12, height = 12): SVGGElement {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('data-note-id', id);
  // Mock getBBox on the element
  (g as unknown as { getBBox: () => { x: number; y: number; width: number; height: number } }).getBBox = () => ({
    x,
    y,
    width,
    height,
  });
  return g;
}

describe('ScoreViewport loop visuals in SVG', () => {
  let container: HTMLDivElement;
  let svg: SVGSVGElement;

  beforeEach(() => {
    container = document.createElement('div');
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    container.appendChild(svg);
  });

  it('draws .score-armed-marker when armedNoteId is set', () => {
    const noteEl = createSvgNoteElement('n1', 100, 50);
    svg.appendChild(noteEl);

    syncLoopVisuals(container, null, 'n1');

    const marker = container.querySelector('.score-armed-marker');
    expect(marker).not.toBeNull();
    expect(marker?.getAttribute('stroke')).toBe('#f0a630');
    expect(marker?.getAttribute('cx')).toBe('106'); // 100 + 12/2
    expect(marker?.getAttribute('cy')).toBe('56');  // 50 + 12/2
  });

  it('removes .score-armed-marker when armedNoteId becomes null', () => {
    const noteEl = createSvgNoteElement('n1', 100, 50);
    svg.appendChild(noteEl);

    syncLoopVisuals(container, null, 'n1');
    expect(container.querySelectorAll('.score-armed-marker').length).toBe(1);

    syncLoopVisuals(container, null, null);
    expect(container.querySelectorAll('.score-armed-marker').length).toBe(0);
  });

  it('draws .score-loop-band and .score-loop-marker when loopSpan is set', () => {
    const n1 = createSvgNoteElement('n1', 50, 40, 10, 10);
    const n2 = createSvgNoteElement('n2', 150, 40, 10, 10);
    svg.appendChild(n1);
    svg.appendChild(n2);

    const loopSpan: NoteLoopRange = { startNoteId: 'n1', endNoteId: 'n2' };
    const soloIds = ['n1', 'n2'];

    syncLoopVisuals(container, loopSpan, null, soloIds);

    const bands = container.querySelectorAll('.score-loop-band');
    expect(bands.length).toBeGreaterThan(0);

    const markers = container.querySelectorAll('.score-loop-marker');
    expect(markers.length).toBe(2); // start marker and end marker
  });

  it('re-running syncLoopVisuals does not duplicate bands or markers', () => {
    const n1 = createSvgNoteElement('n1', 50, 40, 10, 10);
    const n2 = createSvgNoteElement('n2', 150, 40, 10, 10);
    svg.appendChild(n1);
    svg.appendChild(n2);

    const loopSpan: NoteLoopRange = { startNoteId: 'n1', endNoteId: 'n2' };
    const soloIds = ['n1', 'n2'];

    syncLoopVisuals(container, loopSpan, null, soloIds);
    expect(container.querySelectorAll('.score-loop-band').length).toBe(1);
    expect(container.querySelectorAll('.score-loop-marker').length).toBe(2);

    // Call again (e.g. simulated re-render restore)
    syncLoopVisuals(container, loopSpan, null, soloIds);
    expect(container.querySelectorAll('.score-loop-band').length).toBe(1);
    expect(container.querySelectorAll('.score-loop-marker').length).toBe(2);
  });

  it('syncHoldProgress draws and updates .score-hold-ring', () => {
    const n1 = createSvgNoteElement('n1', 100, 50, 12, 12);
    svg.appendChild(n1);

    // Progress 0.5
    syncHoldProgress(container, 'n1', 0.5);
    const ring = container.querySelector('.score-hold-ring');
    expect(ring).not.toBeNull();
    expect(ring?.getAttribute('stroke')).toBe('#f0a630');

    // Progress 0 cleans up the ring
    syncHoldProgress(container, null, 0);
    expect(container.querySelector('.score-hold-ring')).toBeNull();
  });

  it('groups notes with ledger-line leaps on the same system and splits systems 150 px apart', () => {
    // System 1: n1 and n2 are 60 px apart in Y (e.g. ledger line leap)
    const n1 = createSvgNoteElement('n1', 50, 40, 10, 10);
    const n2 = createSvgNoteElement('n2', 150, 100, 10, 10);
    // System 2: 150 px below system 1 (190 vs 40), n3 and n4 are 60 px apart in Y
    const n3 = createSvgNoteElement('n3', 50, 190, 10, 10);
    const n4 = createSvgNoteElement('n4', 150, 250, 10, 10);

    svg.appendChild(n1);
    svg.appendChild(n2);
    svg.appendChild(n3);
    svg.appendChild(n4);

    const loopSpan: NoteLoopRange = { startNoteId: 'n1', endNoteId: 'n4' };
    const soloIds = ['n1', 'n2', 'n3', 'n4'];

    syncLoopVisuals(container, loopSpan, null, soloIds);

    // Must group into exactly 2 systems -> 2 loop bands
    const bands = container.querySelectorAll('.score-loop-band');
    expect(bands.length).toBe(2);
  });
});
