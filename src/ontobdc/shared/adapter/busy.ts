type Screen = { overlay: HTMLElement; label: HTMLElement };

/** The work that goes on now, in the order it began. */
const going = new Set<{ label: string }>();
let screen: Screen | undefined;

function darken(): Screen {
  const overlay = document.createElement('div');
  overlay.className = 'busy-overlay';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.setAttribute('aria-busy', 'true');
  const spinner = document.createElement('span');
  spinner.className = 'home-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'busy-label';
  overlay.append(spinner, label);
  document.body.append(overlay);
  return { overlay, label };
}

/** Makes the screen say what the work that began last is doing, and takes it off when there is none. */
function refresh(): void {
  const last = [...going].at(-1);
  if (!last) {
    screen?.overlay.remove();
    screen = undefined;
    return;
  }
  screen ??= darken();
  screen.label.textContent = last.label;
}

/**
 * Darkens the whole application and shows a spinner with what is going on, for as long as it goes on, so nothing is touched meanwhile.
 * Returns what takes it off, which is to be called when the work is over, whatever came of it.
 *
 * The application is darkened once, however much work goes on at the same time: the screen says what the work that began last is doing, says
 * what the one before it is doing when that one is over, and is taken off when the last is over. A work of steps says the next one by showing
 * it before it takes off the one before, so the screen is not taken off between them.
 */
export function showBusy(label: string): () => void {
  const work = { label };
  going.add(work);
  refresh();
  return () => {
    going.delete(work);
    refresh();
  };
}
