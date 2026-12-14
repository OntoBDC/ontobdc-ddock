import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { pythonStageKey, watchPython } from '@/ontobdc/shared/adapter/python-state';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { translate } from '@/ontobdc/shared/plugin/i18n';
import type { PythonLoadStage } from '@/ontobdc/shared/domain/model/python-state';

/** A tab that reads in less than this does not darken the screen: it would only flash. */
const SHOW_AFTER_MS = 150;

/**
 * On a phone a tab takes the whole screen, so while one is reading what it shows the screen is darkened and a spinner
 * turns, until it is drawn; while the Python runtime is still loading, which is what the tab waits for, the spinner
 * says what the runtime is doing. Returns how to stop listening.
 */
export function initPanelLoading(): () => void {
  const loading = new Set<string>();
  let overlay: HTMLElement | undefined;
  let timer: number | undefined;
  /** The step of loading the Python runtime is at, while it loads. */
  let stage: PythonLoadStage | undefined;

  /** Says under the spinner what the runtime is doing, while it loads. */
  const describe = (): void => {
    overlay?.querySelector('.panel-loading-label')?.remove();
    if (!overlay || !stage) return;
    const label = document.createElement('span');
    label.className = 'panel-loading-label';
    label.textContent = translate(pythonStageKey(stage));
    overlay.append(label);
  };
  const show = (): void => {
    timer = undefined;
    if (loading.size === 0 || overlay) return;
    overlay = document.createElement('div');
    overlay.className = 'panel-loading';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-label', translate('panel.loading'));
    const spinner = document.createElement('span');
    spinner.className = 'home-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    overlay.append(spinner);
    document.body.append(overlay);
    describe();
  };
  const hide = (): void => {
    if (loading.size > 0) return;
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
    overlay?.remove();
    overlay = undefined;
  };

  const unsubscribe = [
    eventBus.subscribe('presentation.main.panel.loading.started', ({ payload }) => {
      if (!payload || !isMobile()) return;
      loading.add(payload.id);
      if (timer === undefined && !overlay) timer = window.setTimeout(show, SHOW_AFTER_MS);
    }),
    eventBus.subscribe('presentation.main.panel.loading.finished', ({ payload }) => {
      if (!payload) return;
      loading.delete(payload.id);
      hide();
    }),
    watchPython('panel-loading', (python) => {
      stage = python.stage;
      describe();
    }),
  ];
  return () => {
    unsubscribe.forEach((stop) => stop());
    loading.clear();
    hide();
  };
}
