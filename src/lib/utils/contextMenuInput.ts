const TOUCH_CONTEXT_MENU_WINDOW_MS = 2000;
const TOUCH_CONTEXT_MENU_RADIUS_PX = 48;

export type RecentTouchInput = { x: number; y: number; at: number };

/** Recognize touch-generated context menus without treating a hybrid device as touch-only. */
export function isTouchContextMenu(
  event: MouseEvent,
  recentTouch: RecentTouchInput | null,
  now: number,
): boolean {
  const pointerType = (event as MouseEvent & { pointerType?: string }).pointerType;
  if (pointerType) return pointerType === 'touch';
  if (!recentTouch || now - recentTouch.at > TOUCH_CONTEXT_MENU_WINDOW_MS || now < recentTouch.at) return false;
  return Math.hypot(event.clientX - recentTouch.x, event.clientY - recentTouch.y) <= TOUCH_CONTEXT_MENU_RADIUS_PX;
}
