const MOBILE_VIEWPORT = '(max-width: 768px)';

/** Whether the application is laid out for a phone: the tabs open in one place and the menu is a drawer. The CSS follows the same query. */
export function isMobile(): boolean {
  return window.matchMedia(MOBILE_VIEWPORT).matches;
}

/** Calls the listener when the viewport crosses the limit between the desktop and the mobile layout; returns how to stop. */
export function onViewportModeChange(listener: () => void): () => void {
  const query = window.matchMedia(MOBILE_VIEWPORT);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

/**
 * Opens what the element shows: a double click with a mouse, and a tap on a phone, where there is no double click. The
 * viewport is asked when the gesture happens, so the layout can change while the element is on screen.
 */
export function onOpenGesture(element: HTMLElement, open: () => void): void {
  element.addEventListener('click', () => { if (isMobile()) open(); });
  element.addEventListener('dblclick', () => { if (!isMobile()) open(); });
}
