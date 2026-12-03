// FortuneSheet handles cell selection with mouse events, while its overlay
// handles touch gestures for scrolling. This bridge keeps quick swipes for
// scrolling, maps taps to cell selection, and maps a held drag to range selection.

const CELL_AREA_SELECTOR = '.fortune-cell-area';
const FILL_HANDLE_SELECTOR = '.luckysheet-cs-fillhandle';
const MOVE_THRESHOLD_PX = 10;
const RANGE_SELECTION_HOLD_MS = 180;
const CONTEXT_MENU_TOUCH_WINDOW_MS = 2_000;

type TouchGesture = {
  identifier: number;
  start: Touch;
  last: Touch;
  target: HTMLElement;
  selectionArmed: boolean;
  selecting: boolean;
};

type ContextMenuRelease = {
  x: number;
  y: number;
  expiresAt: number;
};

function elementFromTouch(touch: Touch): Element | null {
  const target = touch.target;
  if (target instanceof Element) return target;
  if (target instanceof Node) return target.parentElement;
  return null;
}

function touchWithIdentifier(touches: TouchList, identifier: number): Touch | undefined {
  for (let index = 0; index < touches.length; index += 1) {
    const touch = touches[index];
    if (touch?.identifier === identifier) return touch;
  }
  return undefined;
}

function dispatchMouse(type: 'mousedown' | 'mousemove' | 'mouseup', target: EventTarget, touch: Touch) {
  target.dispatchEvent(new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: type === 'mouseup' ? 0 : 1,
    clientX: touch.clientX,
    clientY: touch.clientY,
    screenX: touch.screenX,
    screenY: touch.screenY,
  }));
}

export function installCellSelectTouchSupport(container: HTMLElement): () => void {
  let gesture: TouchGesture | null = null;
  let selectionArmTimer: number | null = null;
  let contextMenuRelease: ContextMenuRelease | null = null;
  let lastCellTouchAt = 0;

  const clearGesture = (releaseSelection = false) => {
    if (selectionArmTimer !== null) {
      window.clearTimeout(selectionArmTimer);
      selectionArmTimer = null;
    }
    const active = gesture;
    gesture = null;
    if (releaseSelection && active?.selecting) {
      dispatchMouse('mouseup', document, active.last);
    }
  };

  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) {
      clearGesture(true);
      return;
    }

    const touch = event.changedTouches[0];
    if (!touch) return;
    const element = elementFromTouch(touch) ?? elementFromTouchTarget(event.target);
    if (!element || element.closest(FILL_HANDLE_SELECTOR)) return;
    const cellArea = element.closest(CELL_AREA_SELECTOR);
    if (!(cellArea instanceof HTMLElement)) return;

    lastCellTouchAt = Date.now();
    clearGesture(true);
    gesture = {
      identifier: touch.identifier,
      start: touch,
      last: touch,
      target: cellArea,
      selectionArmed: false,
      selecting: false,
    };
    const identifier = touch.identifier;
    selectionArmTimer = window.setTimeout(() => {
      if (gesture?.identifier === identifier) gesture.selectionArmed = true;
      selectionArmTimer = null;
    }, RANGE_SELECTION_HOLD_MS);
  };

  const onTouchMove = (event: TouchEvent) => {
    const active = gesture;
    if (!active) return;
    const moved = touchWithIdentifier(event.touches, active.identifier);
    if (!moved) {
      clearGesture(true);
      return;
    }
    active.last = moved;

    if (!active.selecting) {
      const dx = moved.clientX - active.start.clientX;
      const dy = moved.clientY - active.start.clientY;
      if (Math.hypot(dx, dy) <= MOVE_THRESHOLD_PX) return;
      if (!active.selectionArmed) {
        clearGesture();
        return;
      }

      active.selecting = true;
      if (selectionArmTimer !== null) {
        window.clearTimeout(selectionArmTimer);
        selectionArmTimer = null;
      }
      event.preventDefault();
      event.stopPropagation();
      dispatchMouse('mousedown', active.target, active.start);
      dispatchMouse('mousemove', document, moved);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    dispatchMouse('mousemove', document, moved);
  };

  const onTouchEnd = (event: TouchEvent) => {
    const active = gesture;
    if (!active) return;
    const ended = touchWithIdentifier(event.changedTouches, active.identifier);
    if (!ended) {
      if (!touchWithIdentifier(event.touches, active.identifier)) clearGesture(true);
      return;
    }

    active.last = ended;
    if (active.selecting) {
      event.preventDefault();
      dispatchMouse('mousemove', document, ended);
      dispatchMouse('mouseup', document, ended);
    } else {
      dispatchMouse('mousedown', active.target, ended);
    }
    clearGesture();
  };

  const onTouchCancel = () => {
    clearGesture(true);
  };

  const onDocumentTouchStart = (event: TouchEvent) => {
    const target = elementFromTouchTarget(event.target);
    if (!target || target.closest(FILL_HANDLE_SELECTOR)) return;
    if (target.closest(CELL_AREA_SELECTOR)) lastCellTouchAt = Date.now();
  };

  const onContextMenu = (event: Event) => {
    if (!elementFromTouchTarget(event.target)?.closest(CELL_AREA_SELECTOR)) return;
    const sourceCapabilities = (event as MouseEvent & {
      sourceCapabilities?: { firesTouchEvents: boolean };
    }).sourceCapabilities;
    if (sourceCapabilities?.firesTouchEvents === false) return;
    if (!sourceCapabilities && Date.now() - lastCellTouchAt > CONTEXT_MENU_TOUCH_WINDOW_MS) return;

    const mouseEvent = event as MouseEvent;
    contextMenuRelease = {
      x: mouseEvent.clientX,
      y: mouseEvent.clientY,
      expiresAt: Date.now() + 1_000,
    };
    clearGesture(true);
  };

  const onCompatibilityMouseEvent = (event: MouseEvent) => {
    const target = elementFromTouchTarget(event.target);
    if (!target?.closest(CELL_AREA_SELECTOR)) return;

    const release = contextMenuRelease;
    if (!release) return;
    if (Date.now() > release.expiresAt) {
      contextMenuRelease = null;
      return;
    }

    const sourceCapabilities = (event as MouseEvent & {
      sourceCapabilities?: { firesTouchEvents: boolean };
    }).sourceCapabilities;
    if (sourceCapabilities && !sourceCapabilities.firesTouchEvents) return;
    if (!sourceCapabilities && !window.matchMedia?.('(pointer: coarse)').matches) return;
    if (Math.hypot(event.clientX - release.x, event.clientY - release.y) > 3) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'click') contextMenuRelease = null;
  };

  container.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  container.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
  container.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
  container.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: true });
  document.addEventListener('touchstart', onDocumentTouchStart, true);
  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('mousedown', onCompatibilityMouseEvent, true);
  document.addEventListener('mouseup', onCompatibilityMouseEvent, true);
  document.addEventListener('click', onCompatibilityMouseEvent, true);

  return () => {
    clearGesture(true);
    container.removeEventListener('touchstart', onTouchStart, true);
    container.removeEventListener('touchmove', onTouchMove, true);
    container.removeEventListener('touchend', onTouchEnd, true);
    container.removeEventListener('touchcancel', onTouchCancel, true);
    document.removeEventListener('touchstart', onDocumentTouchStart, true);
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('mousedown', onCompatibilityMouseEvent, true);
    document.removeEventListener('mouseup', onCompatibilityMouseEvent, true);
    document.removeEventListener('click', onCompatibilityMouseEvent, true);
  };
}

function elementFromTouchTarget(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target;
  if (target instanceof Node) return target.parentElement;
  return null;
}
