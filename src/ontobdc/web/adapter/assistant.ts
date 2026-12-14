import { createDockview, themeLight, themeVisualStudio } from 'dockview';
import { describePanel, setActivePanel } from '@/ontobdc/shared/adapter/active-panel';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { getTheme, onThemeChange } from '@/ontobdc/shared/adapter/theme';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { createDockComponentFactory, observePanelClosures, type PanelFactory } from '@/ontobdc/shared/adapter/view';
import { onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

/**
 * Mount the assistant tab after the shell creates its host. On a phone this is the only place the tabs open: the
 * ones that are asked of the surface open here too, and say they belong to it when they are closed or activated.
 */
export function initAssistant(factories: Record<string, PanelFactory>): () => void {
  let disposeAssistant: (() => void) | undefined;

  const unsubscribeLayout = eventBus.subscribe('presentation.main.layout.loaded', () => {
    disposeAssistant?.();
    const host = document.querySelector<HTMLDivElement>('#llm-host');
    if (!host) throw new Error('Assistant panel host not found');

    const dockview = createDockview(host, {
      theme: getTheme() === 'light' ? themeLight : themeVisualStudio,
      createComponent: createDockComponentFactory(factories),
    });
    const mobile = isMobile();
    // The container each tab was asked of; the assistant's own tab is not in it.
    const owners = new Map<string, string>();
    const unsubscribeClosures = observePanelClosures(dockview, (id) => owners.get(id) ?? 'assistant');
    const unsubscribeOpenRequests = eventBus.subscribe('presentation.main.panel.open.requested', ({ payload }) => {
      if (!payload || !(payload.container === 'assistant' || (mobile && payload.container === 'surface'))) return;
      if (payload.container === 'surface') owners.set(payload.id, 'surface');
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
    const unsubscribeCloseRequests = eventBus.subscribe('presentation.main.panel.close.requested', ({ payload }) => {
      if (!mobile || payload?.container !== 'surface') return;
      dockview.getPanel(payload.id)?.api.close();
    });
    const unsubscribeTitleRequests = eventBus.subscribe('presentation.main.panel.title.requested', ({ payload }) => {
      if (!payload || !(payload.container === 'assistant' || (mobile && payload.container === 'surface'))) return;
      dockview.getPanel(payload.id)?.api.setTitle(payload.title);
    });
    // What the surface says of its active tab, the assistant's tab is none of.
    const activation = mobile
      ? dockview.onDidActivePanelChange((change) => {
          const id = change.panel && owners.get(change.panel.id) === 'surface' ? change.panel.id : null;
          setActivePanel(id);
          eventBus.publish('presentation.main.panel.activated', 'assistant', {
            container: 'surface',
            id,
            ...(id === null ? { kind: 'other' as const } : describePanel(id)),
          });
        })
      : undefined;
    disposeAssistant = () => {
      unsubscribeClosures();
      unsubscribeOpenRequests();
      unsubscribeTitleRequests();
      dockview.dispose();
    };
    dockview.addPanel({ id: 'assistant', component: 'assistant', title: translate('assistant.tab'), });

    const unsubscribeTheme = onThemeChange((theme) => {
      dockview.updateOptions({ theme: theme === 'light' ? themeLight : themeVisualStudio });
    });
    const unsubscribeLocale = onLocaleChange(() => {
      dockview.getPanel('assistant')?.api.setTitle(translate('assistant.tab'));
    });
    disposeAssistant = () => {
      activation?.dispose();
      if (mobile) setActivePanel(null);
      unsubscribeClosures();
      unsubscribeOpenRequests();
      unsubscribeCloseRequests();
      unsubscribeTitleRequests();
      unsubscribeTheme();
      unsubscribeLocale();
      dockview.dispose();
    };
  });

  return () => {
    unsubscribeLayout();
    disposeAssistant?.();
  };
}
