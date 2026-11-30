import { describe, expect, it, vi } from 'vitest';
import { installFillHandleTouchSupport } from '../../src/lib/spreadsheet/touchFillHandle';

function makeTouch(identifier: number, x: number, y: number): Touch {
  return {
    identifier,
    target: document.body,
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
): TouchEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as TouchEvent;
  Object.defineProperties(event, {
    touches: { value: touches },
    changedTouches: { value: changedTouches },
  });
  return event;
}

describe('spreadsheet fill-handle touch support', () => {
  it('adapts a touch drag into the mouse events FortuneSheet uses', () => {
    const container = document.createElement('div');
    const fillHandle = document.createElement('div');
    fillHandle.className = 'luckysheet-cs-fillhandle';
    container.append(fillHandle);
    document.body.append(container);
    const selection = [{ row: [0, 1], column: [2, 2] }];
    const workbook = {
      getSelection: vi.fn(() => selection),
      setSelection: vi.fn(),
    };
    const dispose = installFillHandleTouchSupport(container, () => workbook);
    const events: string[] = [];
    const onMouseMove = () => events.push('mousemove');
    const onMouseUp = () => events.push('mouseup');
    fillHandle.addEventListener('mousedown', () => events.push('mousedown'));
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);

    const start = makeTouch(4, 20, 30);
    const move = makeTouch(4, 20, 80);
    const startEvent = touchEvent('touchstart', [start], [start]);
    fillHandle.dispatchEvent(startEvent);
    document.dispatchEvent(touchEvent('touchmove', [move], [move]));
    document.dispatchEvent(touchEvent('touchend', [], [move]));

    expect(startEvent.defaultPrevented).toBe(true);
    expect(events).toEqual(['mousedown', 'mousemove', 'mousemove', 'mouseup']);
    expect(workbook.setSelection).not.toHaveBeenCalled();

    dispose();
    container.remove();
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
  });

  it('cancels interrupted drags and restores the original selection', () => {
    const container = document.createElement('div');
    const fillHandle = document.createElement('div');
    fillHandle.className = 'luckysheet-cs-fillhandle';
    container.append(fillHandle);
    document.body.append(container);
    const selection = [{ row: [1, 2], column: [3, 3] }];
    const workbook = {
      getSelection: vi.fn(() => selection),
      setSelection: vi.fn(),
    };
    const dispose = installFillHandleTouchSupport(container, () => workbook);
    const end = vi.fn();
    document.addEventListener('mouseup', end);

    const start = makeTouch(5, 25, 35);
    fillHandle.dispatchEvent(touchEvent('touchstart', [start], [start]));
    document.dispatchEvent(touchEvent('touchmove', [makeTouch(5, 25, 95)], [makeTouch(5, 25, 95)]));
    document.dispatchEvent(touchEvent('touchcancel', [], [start]));

    expect(end).toHaveBeenCalledTimes(1);
    expect(workbook.setSelection).toHaveBeenCalledWith(selection);
    document.removeEventListener('mouseup', end);
    dispose();
    container.remove();
  });

  it('restores a cloned selection when source ranges change during a gesture', () => {
    const container = document.createElement('div');
    const fillHandle = document.createElement('div');
    fillHandle.className = 'luckysheet-cs-fillhandle';
    container.append(fillHandle);
    document.body.append(container);
    const selection = [{ row: [1, 2], column: [3, 3], row_focus: 2 }];
    const workbook = {
      getSelection: vi.fn(() => selection),
      setSelection: vi.fn(),
    };
    const dispose = installFillHandleTouchSupport(container, () => workbook);
    const start = makeTouch(10, 25, 35);

    fillHandle.dispatchEvent(touchEvent('touchstart', [start], [start]));
    selection[0]!.row[0] = 9;
    selection[0]!.column[0] = 8;
    selection[0]!.row_focus = 7;
    document.dispatchEvent(touchEvent('touchcancel', [], [start]));

    expect(workbook.setSelection).toHaveBeenCalledWith([
      { row: [1, 2], column: [3, 3], row_focus: 2 },
    ]);

    dispose();
    container.remove();
  });

  it('cancels an active drag and removes listeners during cleanup', () => {
    const container = document.createElement('div');
    const fillHandle = document.createElement('div');
    fillHandle.className = 'luckysheet-cs-fillhandle';
    container.append(fillHandle);
    document.body.append(container);
    const selection = [{ row: [2, 3], column: [4, 4] }];
    const workbook = {
      getSelection: vi.fn(() => selection),
      setSelection: vi.fn(),
    };
    const dispose = installFillHandleTouchSupport(container, () => workbook);
    const mouseDown = vi.fn();
    const mouseMove = vi.fn();
    const mouseUp = vi.fn();
    fillHandle.addEventListener('mousedown', mouseDown);
    document.addEventListener('mousemove', mouseMove);
    document.addEventListener('mouseup', mouseUp);

    const start = makeTouch(8, 35, 45);
    fillHandle.dispatchEvent(touchEvent('touchstart', [start], [start]));
    document.dispatchEvent(touchEvent('touchmove', [makeTouch(8, 35, 75)], [makeTouch(8, 35, 75)]));
    dispose();

    expect(mouseUp).toHaveBeenCalledTimes(1);
    expect(workbook.setSelection).toHaveBeenCalledWith(selection);

    const nextTouch = makeTouch(9, 40, 50);
    const nextStart = touchEvent('touchstart', [nextTouch], [nextTouch]);
    fillHandle.dispatchEvent(nextStart);
    document.dispatchEvent(touchEvent('touchmove', [nextTouch], [nextTouch]));
    document.dispatchEvent(touchEvent('touchend', [], [nextTouch]));
    const contextMenu = new Event('contextmenu', { bubbles: true, cancelable: true });
    fillHandle.dispatchEvent(contextMenu);

    expect(nextStart.defaultPrevented).toBe(false);
    expect(contextMenu.defaultPrevented).toBe(false);
    expect(mouseDown).toHaveBeenCalledTimes(1);
    expect(mouseMove).toHaveBeenCalledTimes(1);
    expect(mouseUp).toHaveBeenCalledTimes(1);

    fillHandle.removeEventListener('mousedown', mouseDown);
    document.removeEventListener('mousemove', mouseMove);
    document.removeEventListener('mouseup', mouseUp);
    container.remove();
  });

  it('suppresses context menus only on the fill handle', () => {
    const container = document.createElement('div');
    const fillHandle = document.createElement('div');
    const cell = document.createElement('div');
    fillHandle.className = 'luckysheet-cs-fillhandle';
    container.append(fillHandle, cell);
    document.body.append(container);
    const workbook = {
      getSelection: () => [{ row: [0], column: [0] }],
      setSelection: vi.fn(),
    };
    const dispose = installFillHandleTouchSupport(container, () => workbook);
    const downstream = vi.fn();
    fillHandle.addEventListener('contextmenu', downstream);
    cell.addEventListener('contextmenu', downstream);

    const fillMenu = new Event('contextmenu', { bubbles: true, cancelable: true });
    fillHandle.dispatchEvent(fillMenu);
    const cellMenu = new Event('contextmenu', { bubbles: true, cancelable: true });
    cell.dispatchEvent(cellMenu);
    const touch = makeTouch(7, 30, 40);
    fillHandle.dispatchEvent(touchEvent('touchstart', [touch], [touch]));
    const activeGestureCellMenu = new Event('contextmenu', { bubbles: true, cancelable: true });
    cell.dispatchEvent(activeGestureCellMenu);
    document.dispatchEvent(touchEvent('touchcancel', [], [touch]));

    expect(fillMenu.defaultPrevented).toBe(true);
    expect(cellMenu.defaultPrevented).toBe(false);
    expect(activeGestureCellMenu.defaultPrevented).toBe(false);
    expect(downstream).toHaveBeenCalledTimes(2);

    dispose();
    container.remove();
  });

  it('leaves ordinary spreadsheet touch events alone', () => {
    const container = document.createElement('div');
    const cell = document.createElement('div');
    container.append(cell);
    document.body.append(container);
    const dispose = installFillHandleTouchSupport(container, () => null);
    const touch = makeTouch(6, 30, 40);
    const event = touchEvent('touchstart', [touch], [touch]);

    cell.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    dispose();
    container.remove();
  });
});
