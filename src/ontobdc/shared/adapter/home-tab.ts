let open = 0;

/** The Home tab was mounted: it is open until it is disposed. */
export function homeTabOpened(): void {
  open += 1;
}

/** The Home tab was disposed. */
export function homeTabClosed(): void {
  if (open === 0) throw new Error('The Home tab was closed, and it was not open.');
  open -= 1;
}

/** Whether the Home tab is open: a phone has none, and on the desktop the person may close it. */
export function isHomeTabOpen(): boolean {
  return open > 0;
}
