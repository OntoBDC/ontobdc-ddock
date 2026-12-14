import { pythonStageKey, watchPython } from '@/ontobdc/shared/adapter/python-state';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import type { PythonLoadStage, PythonState } from '@/ontobdc/shared/domain/model/python-state';
import { applyTranslations } from '@/ontobdc/shared/plugin/i18n';

/** Mount a runtime indicator; return cleanup for all its subscriptions. */
export function mountPythonStatus(host: HTMLElement): () => void {
  const indicator = document.createElement('span');
  indicator.className = 'python-status';
  indicator.setAttribute('role', 'status');
  indicator.setAttribute('aria-live', 'polite');
  const STAGES: Record<PythonLoadStage, string> = { runtime: 'loading the runtime', packages: 'loading the packages', wheels: 'installing the packages of the project' };
  const update = ({ ready, stage }: PythonState): void => {
    const label = `${Runtime.isServer() ? 'Server' : 'Pyodide'}: ${ready ? 'connected' : stage ? STAGES[stage] : 'disconnected'}`;
    indicator.dataset.state = ready ? 'connected' : stage ? 'loading' : 'unplugged';
    indicator.title = label;
    indicator.setAttribute('aria-label', label);
    const paths = ready
      ? '<path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0ZM12 17v5"/>'
      : '<path d="m3 3 18 18M9 3v3M15 3v5M12 8h5v4M7 8v4a5 5 0 0 0 5 5M12 17v5"/>';
    indicator.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
    // What it is doing, in words, while it loads: the plug alone only says that something is going on.
    if (!ready && stage) {
      const text = document.createElement('span');
      text.className = 'python-status-text';
      text.dataset.i18n = pythonStageKey(stage);
      indicator.append(text);
      applyTranslations(indicator);
    }
  };
  update({ ready: false });
  host.prepend(indicator);
  const stopWatching = watchPython('python-status', update);
  return () => {
    stopWatching();
    indicator.remove();
  };
}
