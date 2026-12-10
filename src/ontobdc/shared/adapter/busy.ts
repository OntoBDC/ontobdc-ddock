/**
 * Darkens the whole application and shows a spinner with what is going on, for as long as it goes on, so nothing is touched meanwhile.
 * Returns what takes it off, which is to be called when the work is over, whatever came of it.
 */
export function showBusy(label: string): () => void {
  const overlay = document.createElement('div');
  overlay.className = 'busy-overlay';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.setAttribute('aria-busy', 'true');
  const spinner = document.createElement('span');
  spinner.className = 'home-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.className = 'busy-label';
  text.textContent = label;
  overlay.append(spinner, text);
  document.body.append(overlay);

  return () => overlay.remove();
}
