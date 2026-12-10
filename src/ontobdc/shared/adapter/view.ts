
import type { createDockview } from 'dockview';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';

/** Observe native removals so all tabs in this container publish the same event; `container` may tell it by tab. */
export function observePanelClosures(
  dockview: ReturnType<typeof createDockview>,
  container: string | ((id: string) => string),
): () => void {
  const listener = dockview.onDidRemovePanel((panel) => {
    const owner = typeof container === 'string' ? container : container(panel.id);
    eventBus.publish('presentation.main.panel.closed', owner, {
      container: owner,
      id: panel.id,
      title: panel.title,
    });
  });
  // Unsubscribe before disposing the layout to avoid reporting teardown as user closure.
  return () => listener.dispose();
}

/** What a panel factory returns: its element, and how to tear it down. */
export type Mountable = {
  element: HTMLElement;
  /** Called after Dockview initializes and attaches the panel element. */
  mounted?: () => void;
  dispose?: () => void;
};

/**
 * Tells when the tab of a panel is reading what it shows: the panel puts `data-state="loading"` on its element for as long
 * as it is, and anything else when it is not. Returns how to stop, which says it is over.
 */
export function watchPanelLoading(id: string, element: HTMLElement): () => void {
  let loading = false;
  const update = (): void => {
    const now = element.dataset.state === 'loading';
    if (now === loading) return;
    loading = now;
    eventBus.publish(now ? 'presentation.main.panel.loading.started' : 'presentation.main.panel.loading.finished', 'panel', { id });
  };
  update();
  const observer = new MutationObserver(update);
  observer.observe(element, { attributes: true, attributeFilter: ['data-state'] });
  return () => {
    observer.disconnect();
    if (loading) eventBus.publish('presentation.main.panel.loading.finished', 'panel', { id });
  };
}

/** Builds a panel; `id` is the Dockview panel id (e.g. which file a viewer shows). */
export type PanelFactory = (panel: { id: string }) => HTMLElement | Mountable;

export function toMountable(result: HTMLElement | Mountable): Mountable {
  if (result instanceof HTMLElement) return { element: result, dispose: () => result.remove() };
  return result;
}

export function createDockComponentFactory(
  factories: Record<string, PanelFactory>,
): DockviewComponentFactory {
  return ({ id, name }) => {
    const factory = factories[name];
    if (!factory) throw new Error(`Unknown Dockview component: ${name}`);
    const mountable = toMountable(factory({ id }));
    let disposed = false;
    let stopWatching: (() => void) | undefined;
    return {
      get element() { return mountable.element; },
      init: () => {
        queueMicrotask(() => {
          if (disposed || !mountable.element.isConnected) return;
          mountable.mounted?.();
          stopWatching = watchPanelLoading(id, mountable.element);
        });
      },
      dispose: () => {
        disposed = true;
        stopWatching?.();
        // Whoever keeps something applied to the panel lets it go when it sees this.
        const element = mountable.element as Partial<HTMLElement>;
        if (element.dataset) element.dataset.disposed = 'true';
        mountable.dispose?.();
      },
    };
  };
}

type DockviewComponentFactory = NonNullable<Parameters<typeof createDockview>[1]> extends never
  ? never
  : Exclude<Parameters<typeof createDockview>[1], undefined>['createComponent'];
