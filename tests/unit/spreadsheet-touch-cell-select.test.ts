import { describe, expect, it, vi } from 'vitest';
import { installCellSelectTouchSupport } from '../../src/lib/spreadsheet/touchCellSelect';

function makeTouch(identifier: number, x: number, y: number, target: EventTarget): Touch {
  return {
    identifier,
    target,
    screenX: x,
    screenY: y,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    radiusX: 1,
    radiusY: 1,
    rotationAngle: 0,
    force: 1,
  };
}

function touchEvent(
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  touches: Touch[],
  changedTouches: Touch[],
  target?: EventTarget,
): TouchEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as TouchEvent;
  Object.defineProperties(event, {
    touches: { value: touches },
    changedTouches: { value: changedTouches },
  });
  if (target) Object.defineProperty(event, 'target', { value: target });
  return event;
}

function makeFixture() {
  const container = document.createElement('div');
  const overlay = document.createElement('div');
  overlay.className = 'fortune-sheet-overlay';
  const cellArea = document.createElement('div');
  cellArea.className = 'fortune-cell-area';
  const cell = document.createElement('div');
  cell.className = 'luckysheet-cell-flow';
  cellArea.append(cell);
  overlay.append(cellArea);
  container.append(overlay);
  document.body.append(container);
  return { container, overlay, cellArea, cell };
}

describe('spreadsheet cell-select touch support', () => {
  it('dispatches mousedown on the cell area when the user taps a cell', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const mousedownTarget: EventTarget[] = [];
    cellArea.addEventListener('mousedown', (e) => mousedownTarget.push(e.currentTarget!));

    const touch = makeTouch(1, 50, 80, cell);
    container.dispatchEvent(touchEvent('touchstart', [touch], [touch], cell));
    container.dispatchEvent(touchEvent('touchend', [], [touch], cell));

    expect(mousedownTarget).toHaveLength(1);
    expect(mousedownTarget[0]).toBe(cellArea);
    dispose();
    container.remove();
  });

  it('mousedown carries the touch coordinates', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    let received: MouseEvent | null = null;
    cellArea.addEventListener('mousedown', (e) => { received = e as MouseEvent; });

    const touch = makeTouch(1, 123, 456, cell);
    container.dispatchEvent(touchEvent('touchstart', [touch], [touch], cell));
    container.dispatchEvent(touchEvent('touchend', [], [touch], cell));

    expect(received?.clientX).toBe(123);
    expect(received?.clientY).toBe(456);
    expect(received?.button).toBe(0);
    expect(received?.buttons).toBe(1);
    dispose();
    container.remove();
  });

  it('does not dispatch mousedown when the finger scrolls past the threshold', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);

    const start = makeTouch(1, 50, 50, cell);
    const moved = makeTouch(1, 50, 80, cell); // 30 px > 10 px threshold
    container.dispatchEvent(touchEvent('touchstart', [start], [start], cell));
    const moveEvent = touchEvent('touchmove', [moved], [moved], cell);
    container.dispatchEvent(moveEvent);
    container.dispatchEvent(touchEvent('touchend', [], [moved], cell));

    expect(mousedowns).not.toHaveBeenCalled();
    expect(moveEvent.defaultPrevented).toBe(false);
    dispose();
    container.remove();
  });

  it('uses a held finger drag to dispatch the range-selection mouse sequence', () => {
    vi.useFakeTimers();
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const events: string[] = [];
    const onMouseMove = () => events.push('mousemove');
    const onMouseUp = () => events.push('mouseup');
    cellArea.addEventListener('mousedown', () => events.push('mousedown'));
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);

    try {
      const start = makeTouch(1, 50, 50, cell);
      const moved = makeTouch(1, 90, 90, cell);
      container.dispatchEvent(touchEvent('touchstart', [start], [start], cell));
      vi.advanceTimersByTime(180);
      const moveEvent = touchEvent('touchmove', [moved], [moved], cell);
      container.dispatchEvent(moveEvent);

      expect(moveEvent.defaultPrevented).toBe(true);
      expect(events).toEqual(['mousedown', 'mousemove']);

      container.dispatchEvent(touchEvent('touchend', [], [moved], cell));
      expect(events).toEqual(['mousedown', 'mousemove', 'mousemove', 'mouseup']);
    } finally {
      dispose();
      container.remove();
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      vi.useRealTimers();
    }
  });

  it('suppresses touch-generated mouse events at the context-menu origin after long-press', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);
    const menuItem = document.createElement('button');
    container.append(menuItem);
    const menuClicks = vi.fn();
    const cellClicks = vi.fn();
    menuItem.addEventListener('click', menuClicks);
    cell.addEventListener('click', cellClicks);

    const touch = makeTouch(1, 50, 80, cell);
    container.dispatchEvent(touchEvent('touchstart', [touch], [touch], cell));
    const contextMenu = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
    cellArea.dispatchEvent(contextMenu);
    container.dispatchEvent(touchEvent('touchend', [], [touch], cell));

    const menuCompatibilityClick = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
    Object.defineProperty(menuCompatibilityClick, 'sourceCapabilities', {
      value: { firesTouchEvents: true },
    });
    menuItem.dispatchEvent(menuCompatibilityClick);

    const cellCompatibilityClick = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
    Object.defineProperty(cellCompatibilityClick, 'sourceCapabilities', {
      value: { firesTouchEvents: true },
    });
    cell.dispatchEvent(cellCompatibilityClick);

    expect(contextMenu.defaultPrevented).toBe(false);
    expect(mousedowns).not.toHaveBeenCalled();
    expect(menuCompatibilityClick.defaultPrevented).toBe(false);
    expect(menuClicks).toHaveBeenCalledTimes(1);
    expect(cellCompatibilityClick.defaultPrevented).toBe(true);
    expect(cellClicks).not.toHaveBeenCalled();

    const desktopClick = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
    menuItem.dispatchEvent(desktopClick);
    expect(menuClicks).toHaveBeenCalledTimes(2);
    dispose();
    container.remove();
  });

  it('does not suppress desktop mouse events after a mouse context menu', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const clicks = vi.fn();
    cell.addEventListener('click', clicks);

    cellArea.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 50,
      clientY: 80,
    }));
    cell.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: 50,
      clientY: 80,
    }));

    expect(clicks).toHaveBeenCalledTimes(1);
    dispose();
    container.remove();
  });

  it('does not dispatch mousedown when a second finger joins', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);

    const t1 = makeTouch(1, 50, 50, cell);
    const t2 = makeTouch(2, 100, 100, cell);
    container.dispatchEvent(touchEvent('touchstart', [t1], [t1], cell));
    // Second finger joins — multi-touch cancels the tap.
    container.dispatchEvent(touchEvent('touchstart', [t1, t2], [t2], cell));
    container.dispatchEvent(touchEvent('touchend', [t1], [t2], cell));
    container.dispatchEvent(touchEvent('touchend', [], [t1], cell));

    expect(mousedowns).not.toHaveBeenCalled();
    dispose();
    container.remove();
  });

  it('does not act on touches outside the cell area', () => {
    const { container, cellArea } = makeFixture();
    const toolbar = document.createElement('div');
    container.append(toolbar);
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);

    const touch = makeTouch(1, 50, 10, toolbar);
    container.dispatchEvent(touchEvent('touchstart', [touch], [touch], toolbar));
    container.dispatchEvent(touchEvent('touchend', [], [touch], toolbar));

    expect(mousedowns).not.toHaveBeenCalled();
    dispose();
    container.remove();
  });

  it('leaves fill-handle touches alone', () => {
    const { container, cellArea } = makeFixture();
    const fillHandle = document.createElement('div');
    fillHandle.className = 'luckysheet-cs-fillhandle';
    cellArea.append(fillHandle);
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);

    const touch = makeTouch(1, 50, 50, fillHandle);
    container.dispatchEvent(touchEvent('touchstart', [touch], [touch], fillHandle));
    container.dispatchEvent(touchEvent('touchend', [], [touch], fillHandle));

    expect(mousedowns).not.toHaveBeenCalled();
    dispose();
    container.remove();
  });

  it('cancels on touchcancel and fires no mousedown', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);

    const touch = makeTouch(1, 50, 50, cell);
    container.dispatchEvent(touchEvent('touchstart', [touch], [touch], cell));
    container.dispatchEvent(touchEvent('touchcancel', [], [touch], cell));
    container.dispatchEvent(touchEvent('touchend', [], [touch], cell));

    expect(mousedowns).not.toHaveBeenCalled();
    dispose();
    container.remove();
  });

  it('removes all listeners after dispose and fires no further mousedowns', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);

    dispose();

    const touch = makeTouch(1, 50, 50, cell);
    container.dispatchEvent(touchEvent('touchstart', [touch], [touch], cell));
    container.dispatchEvent(touchEvent('touchend', [], [touch], cell));

    expect(mousedowns).not.toHaveBeenCalled();
    container.remove();
  });

  it('does not preventDefault on the touch events — scrolling remains unaffected', () => {
    const { container, cell } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);

    const touch = makeTouch(1, 50, 50, cell);
    const start = touchEvent('touchstart', [touch], [touch], cell);
    container.dispatchEvent(start);
    const end = touchEvent('touchend', [], [touch], cell);
    container.dispatchEvent(end);

    expect(start.defaultPrevented).toBe(false);
    expect(end.defaultPrevented).toBe(false);
    dispose();
    container.remove();
  });

  it('handles a small move within threshold as a tap', () => {
    const { container, cell, cellArea } = makeFixture();
    const dispose = installCellSelectTouchSupport(container);
    const mousedowns = vi.fn();
    cellArea.addEventListener('mousedown', mousedowns);

    const start = makeTouch(1, 50, 50, cell);
    const small = makeTouch(1, 52, 53, cell); // ~2.8 px — within threshold
    container.dispatchEvent(touchEvent('touchstart', [start], [start], cell));
    container.dispatchEvent(touchEvent('touchmove', [small], [small], cell));
    container.dispatchEvent(touchEvent('touchend', [], [small], cell));

    expect(mousedowns).toHaveBeenCalledTimes(1);
    dispose();
    container.remove();
  });
});
