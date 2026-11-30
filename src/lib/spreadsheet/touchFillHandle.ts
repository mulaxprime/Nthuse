import type { WorkbookInstance } from '@fortune-sheet/react';

const FILL_HANDLE_SELECTOR = '.luckysheet-cs-fillhandle';

type WorkbookSelection = NonNullable<ReturnType<WorkbookInstance['getSelection']>>;

type ActiveGesture = {
  identifier: number;
  start: Touch;
  selection: WorkbookSelection;
};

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
    screenX: touch.screenX,
    screenY: touch.screenY,
    clientX: touch.clientX,
    clientY: touch.clientY,
    button: 0,
    buttons: type === 'mouseup' ? 0 : 1,
  }));
}

function eventElement(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target;
  return target instanceof Node ? target.parentElement : null;
}

export function installFillHandleTouchSupport(
  container: HTMLElement,
  getWorkbook: () => Pick<WorkbookInstance, 'getSelection' | 'setSelection'> | null,
): () => void {
  let gesture: ActiveGesture | null = null;

  const removeGestureListeners = () => {
    document.removeEventListener('touchstart', onTouchStartWhileDragging, true);
    document.removeEventListener('touchmove', onTouchMove, true);
    document.removeEventListener('touchend', onTouchEnd, true);
    document.removeEventListener('touchcancel', onTouchCancel, true);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };

  const finishGesture = (cancelled: boolean, lastTouch?: Touch) => {
    const active = gesture;
    if (!active) return;
    gesture = null;
    removeGestureListeners();

    if (cancelled) {
      dispatchMouse('mouseup', document, active.start);
      getWorkbook()?.setSelection(active.selection);
      return;
    }

    if (lastTouch) dispatchMouse('mousemove', document, lastTouch);
    dispatchMouse('mouseup', document, lastTouch ?? active.start);
  };

  const onTouchStartWhileDragging = (event: TouchEvent) => {
    if (!gesture || event.touches.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    finishGesture(true);
  };

  const onTouchMove = (event: TouchEvent) => {
    const active = gesture;
    if (!active) return;
    event.preventDefault();
    event.stopPropagation();

    if (event.touches.length !== 1) {
      finishGesture(true);
      return;
    }

    const touch = touchWithIdentifier(event.touches, active.identifier);
    if (!touch) {
      finishGesture(true);
      return;
    }
    dispatchMouse('mousemove', document, touch);
  };

  const onTouchEnd = (event: TouchEvent) => {
    const active = gesture;
    if (!active) return;
    const touch = touchWithIdentifier(event.changedTouches, active.identifier);
    if (touch) {
      event.preventDefault();
      event.stopPropagation();
      finishGesture(false, touch);
    } else if (!touchWithIdentifier(event.touches, active.identifier)) {
      finishGesture(true);
    }
  };

  const onTouchCancel = (event: TouchEvent) => {
    if (!gesture) return;
    event.preventDefault();
    event.stopPropagation();
    finishGesture(true);
  };

  const onWindowBlur = () => finishGesture(true);
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') finishGesture(true);
  };

  const onContainerTouchStart = (event: TouchEvent) => {
    if (gesture || event.touches.length !== 1) return;
    const handle = eventElement(event.target)?.closest(FILL_HANDLE_SELECTOR);
    if (!(handle instanceof HTMLElement)) return;

    const touch = event.changedTouches[0];
    const selection = getWorkbook()?.getSelection();
    if (!touch || !selection?.length) return;
    const selectionSnapshot = selection.map((range) => ({
      ...range,
      row: [...range.row],
      column: [...range.column],
    }));

    event.preventDefault();
    event.stopPropagation();
    gesture = {
      identifier: touch.identifier,
      start: touch,
      selection: selectionSnapshot,
    };
    dispatchMouse('mousedown', handle, touch);

    document.addEventListener('touchstart', onTouchStartWhileDragging, { capture: true, passive: false });
    document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    document.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
    document.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: false });
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
  };

  const onContainerContextMenu = (event: Event) => {
    if (eventElement(event.target)?.closest(FILL_HANDLE_SELECTOR)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  container.addEventListener('touchstart', onContainerTouchStart, { capture: true, passive: false });
  container.addEventListener('contextmenu', onContainerContextMenu, true);

  return () => {
    finishGesture(true);
    container.removeEventListener('touchstart', onContainerTouchStart, true);
    container.removeEventListener('contextmenu', onContainerContextMenu, true);
  };
}
