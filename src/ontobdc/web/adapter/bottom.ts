import { createDockview, themeLight, themeVisualStudio } from 'dockview';
import { bottomTabs } from '@/ontobdc/shared/adapter/bottom-tabs';
import { isRemoteContainerOpen } from '@/ontobdc/shared/adapter/remote-jobs';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { getTheme, onThemeChange } from '@/ontobdc/shared/adapter/theme';
import { createDockComponentFactory, observePanelClosures, type PanelFactory } from '@/ontobdc/shared/adapter/view';
import { onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

/** Mount the bottom tabs after the shell creates their host. */
export function initBottom(coreFactories: Record<string, PanelFactory>): () => void {
  const addonTabs = bottomTabs();
  const factories: Record<string, PanelFactory> = { ...coreFactories };
  for (const tab of addonTabs) factories[tab.id] = tab.panel;
  let disposeBottom: (() => void) | undefined;

  const unsubscribeLayout = eventBus.subscribe('presentation.main.layout.loaded', () => {
    disposeBottom?.();
    const host = document.querySelector<HTMLDivElement>('#terminal-host');
    if (!host) throw new Error('Bottom panel host not found');

    const dockview = createDockview(host, {
      theme: getTheme() === 'light' ? themeLight : themeVisualStudio,
      createComponent: createDockComponentFactory(factories),
    });
    const unsubscribeClosures = observePanelClosures(dockview, 'bottom');
    const unsubscribeOpenRequests = eventBus.subscribe('presentation.main.panel.open.requested', ({ payload }) => {
      if (payload?.container !== 'bottom') return;
      if (payload.id === 'jobs' && !isRemoteContainerOpen()) return;
      const existing = dockview.getPanel(payload.id);
      if (existing) {
        existing.api.setActive();
        return;
      }
      dockview.addPanel({
        id: payload.id,
        component: payload.component,
        title: payload.title ?? payload.id,
      });
    });
    disposeBottom = () => {
      unsubscribeClosures();
      unsubscribeOpenRequests();
      dockview.dispose();
    };
    dockview.addPanel({ id: 'debug', component: 'debug', title: translate('events.tab'), });
    dockview.addPanel({ id: 'terminal', component: 'terminal', title: translate('terminal.tab'), });
    dockview.addPanel({ id: 'queue', component: 'queue', title: translate('queue.tab'), });
    for (const tab of addonTabs) dockview.addPanel({ id: tab.id, component: tab.id, title: translate(tab.title) });
    // A tab of an addon comes back when it is closed, as the ones of the core do.
    const unsubscribeReopening = eventBus.subscribe('presentation.main.panel.closed', ({ payload }) => {
      const tab = addonTabs.find((candidate) => candidate.id === payload?.id);
      if (!tab) return;
      queueMicrotask(() => {
        if (!dockview.getPanel(tab.id)) dockview.addPanel({ id: tab.id, component: tab.id, title: translate(tab.title) });
      });
    });

    // The jobs are the ones of the server: their tab is there only while a container of a server is open.
    const followContainer = (): void => {
      const panel = dockview.getPanel('jobs');
      if (!isRemoteContainerOpen()) panel?.api.close();
      else if (!panel) dockview.addPanel({ id: 'jobs', component: 'jobs', title: translate('jobs.tab'), inactive: true });
    };
    const unsubscribeContainer = [
      eventBus.subscribe('presentation.container.local.opened', followContainer),
      eventBus.subscribe('presentation.container.remote.opened', followContainer),
      eventBus.subscribe('presentation.container.state.reported', followContainer),
      eventBus.subscribe('presentation.container.updated', followContainer),
    ];
    followContainer();

    const unsubscribeTheme = onThemeChange((theme) => {
      dockview.updateOptions({ theme: theme === 'light' ? themeLight : themeVisualStudio });
    });
    const unsubscribeLocale = onLocaleChange(() => {
      dockview.getPanel('debug')?.api.setTitle(translate('events.tab'));
      dockview.getPanel('terminal')?.api.setTitle(translate('terminal.tab'));
      dockview.getPanel('queue')?.api.setTitle(translate('queue.tab'));
      dockview.getPanel('jobs')?.api.setTitle(translate('jobs.tab'));
      for (const tab of addonTabs) dockview.getPanel(tab.id)?.api.setTitle(translate(tab.title));
    });
    disposeBottom = () => {
      unsubscribeClosures();
      unsubscribeOpenRequests();
      unsubscribeTheme();
      unsubscribeLocale();
      unsubscribeReopening();
      unsubscribeContainer.forEach((stop) => stop());
      dockview.dispose();
    };
  });

  return () => {
    unsubscribeLayout();
    disposeBottom?.();
  };
}
