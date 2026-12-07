import { describe, it, expect, beforeEach } from 'vitest';
import { syncLoopVisuals, syncHoldProgress } from '../../src/components/score/scoreSvg';
import type { NoteLoopRange } from '../../src/types/music';

function addSvgNote(svg: SVGSVGElement, id: string, x: number, y: number, width = 12, height = 12): SVGGElement {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('data-note-id', id);
  (g as unknown as { getBBox: () => { x: number; y: number; width: number; height: number } }).getBBox = () => ({
    x,
    y,
    width,
    height,
  });
  svg.appendChild(g);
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

  it('draws and removes .score-armed-marker based on armedNoteId', () => {
    addSvgNote(svg, 'n1', 100, 50);
    syncLoopVisuals(container, null, 'n1');

    const marker = container.querySelector('.score-armed-marker');
    expect(marker).not.toBeNull();
    expect(marker?.getAttribute('stroke')).toBe('#f0a630');
    expect(marker?.getAttribute('cx')).toBe('106');
    expect(marker?.getAttribute('cy')).toBe('56');

    syncLoopVisuals(container, null, null);
    expect(container.querySelectorAll('.score-armed-marker').length).toBe(0);
  });

  it('draws .score-loop-band and markers idempotently without duplication', () => {
    addSvgNote(svg, 'n1', 50, 40, 10, 10);
    addSvgNote(svg, 'n2', 150, 40, 10, 10);
    const span: NoteLoopRange = { startNoteId: 'n1', endNoteId: 'n2' };
    const soloIds = ['n1', 'n2'];

    syncLoopVisuals(container, span, null, soloIds);
    expect(container.querySelectorAll('.score-loop-band').length).toBe(1);
    expect(container.querySelectorAll('.score-loop-marker').length).toBe(2);

    syncLoopVisuals(container, span, null, soloIds);
    expect(container.querySelectorAll('.score-loop-band').length).toBe(1);
    expect(container.querySelectorAll('.score-loop-marker').length).toBe(2);
  });

  it('syncHoldProgress draws and cleans up .score-hold-ring', () => {
    addSvgNote(svg, 'n1', 100, 50);
    syncHoldProgress(container, 'n1', 0.5);
    const ring = container.querySelector('.score-hold-ring');
    expect(ring?.getAttribute('stroke')).toBe('#f0a630');

    syncHoldProgress(container, null, 0);
    expect(container.querySelector('.score-hold-ring')).toBeNull();
  });

  it('groups notes with ledger-line leaps on same system and splits systems 150 px apart', () => {
    addSvgNote(svg, 'n1', 50, 40, 10, 10);
    addSvgNote(svg, 'n2', 150, 100, 10, 10);
    addSvgNote(svg, 'n3', 50, 190, 10, 10);
    addSvgNote(svg, 'n4', 150, 250, 10, 10);

    const span: NoteLoopRange = { startNoteId: 'n1', endNoteId: 'n4' };
    const soloIds = ['n1', 'n2', 'n3', 'n4'];

    syncLoopVisuals(container, span, null, soloIds);
    expect(container.querySelectorAll('.score-loop-band').length).toBe(2);
  });
});
