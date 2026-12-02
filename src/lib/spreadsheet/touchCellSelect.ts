// FortuneSheet selects cells through mousedown on .fortune-cell-area. Its outer
// .fortune-sheet-overlay handles touchstart only for scrolling and calls
// stopPropagation(), so Android never synthesises the mousedown the cell-area
// needs. This module bridges that gap: a single-finger tap on the cell area fires
// a synthetic mousedown so FortuneSheet's cellAreaMouseDown runs normally.

const CELL_AREA_SELECTOR = '.fortune-cell-area';
const FILL_HANDLE_SELECTOR = '.luckysheet-cs-fillhandle';

// Cancel the tap-to-select gesture if the finger moves more than this many
// pixels — the user is scrolling, not tapping.
const TAP_MOVE_THRESHOLD_PX = 10;

function elementFromTouch(touch: Touch): Element | null {
  const target = touch.target;
  if (target instanceof Element) return target;
  if (target instanceof Node) return target.parentElement;
  return null;
}

export function installCellSelectTouchSupport(container: HTMLElement): () => void {
  let tapId: number | null = null;
  let tapStart: Touch | null = null;
  let tapTarget: Element | null = null;

  const cancel = () => {
    tapId = null;
    tapStart = null;
    tapTarget = null;
  };

  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) { cancel(); return; }
    const touch = event.changedTouches[0];
    if (!touch) return;
    const element = elementFromTouch(touch);
    if (!element) return;
    // Only act when the touch lands inside the cell area.
    const cellArea = element.closest(CELL_AREA_SELECTOR);
    if (!cellArea) return;
    // The fill handle has its own dedicated touch support; leave it alone.
    if (element.closest(FILL_HANDLE_SELECTOR)) return;
    tapId = touch.identifier;
    tapStart = touch;
    tapTarget = cellArea;
  };

  const onTouchMove = (event: TouchEvent) => {
    if (tapId === null || !tapStart) return;
    let moved: Touch | undefined;
    for (let i = 0; i < event.touches.length; i++) {
      const t = event.touches[i];
      if (t && t.identifier === tapId) { moved = t; break; }
    }
    if (!moved) { cancel(); return; }
    const dx = moved.clientX - tapStart.clientX;
    const dy = moved.clientY - tapStart.clientY;
    if (Math.hypot(dx, dy) > TAP_MOVE_THRESHOLD_PX) cancel();
  };

  const onTouchEnd = (event: TouchEvent) => {
    if (tapId === null || !tapStart || !tapTarget) return;
    let ended: Touch | undefined;
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches[i];
      if (t && t.identifier === tapId) { ended = t; break; }
    }
    if (!ended) { cancel(); return; }
    const target = tapTarget;
    const touch = ended;
    cancel();
    // Dispatch the mousedown that FortuneSheet's cellAreaMouseDown expects.
    target.dispatchEvent(new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
      button: 0,
      buttons: 1,
      clientX: touch.clientX,
      clientY: touch.clientY,
      screenX: touch.screenX,
      screenY: touch.screenY,
    }));
  };

  const onTouchCancel = () => cancel();

  // Use capture so these fire before FortuneSheet's bubble-phase overlay handler.
  // Passive because we never call preventDefault here — scrolling is unaffected.
  container.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  container.addEventListener('touchmove', onTouchMove, { capture: true, passive: true });
  container.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
  container.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: true });

  return () => {
    cancel();
    container.removeEventListener('touchstart', onTouchStart, true);
    container.removeEventListener('touchmove', onTouchMove, true);
    container.removeEventListener('touchend', onTouchEnd, true);
    container.removeEventListener('touchcancel', onTouchCancel, true);
  };
}
