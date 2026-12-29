import type { PanelFactory } from '@/ontobdc/shared/adapter/view';
import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';

/**
 * A tab an addon puts in the bottom panel, after the ones of the core. A file in the `plugin/bottom` folder of an addon exports one as its
 * `tab`; taking the file away takes the tab away. Like the tabs of the core, it comes back when it is closed.
 */
export type BottomTab = {
  /** Unique among the tabs of the bottom panel, and different from the ones of the core; it is the id of the Dockview panel. */
  id: string;
  /** The title of the tab, in the language of the screen. */
  title: MessageKey;
  /** Draws what the tab shows. */
  panel: PanelFactory;
};

/** The tabs of the core, which a tab of an addon cannot take the id of. */
const CORE_TABS: ReadonlySet<string> = new Set(['debug', 'terminal', 'queue', 'jobs']);

const modules = import.meta.glob<{ tab?: BottomTab }>(['@/addon/*/ddock/plugin/bottom/*.ts', '!@/addon/*/ddock/plugin/bottom/*.d.ts'], { eager: true });

/** The tabs the addons put in the bottom panel, in the order of their files. */
export function bottomTabs(): BottomTab[] {
  const tabs: BottomTab[] = [];
  const taken = new Set<string>();
  for (const modulePath of Object.keys(modules).sort()) {
    const tab = modules[modulePath].tab;
    if (!tab || typeof tab.id !== 'string' || !tab.id) throw new Error(`The bottom tab file ${modulePath} does not export a tab.`);
    if (typeof tab.title !== 'string' || typeof tab.panel !== 'function') throw new Error(`The bottom tab "${tab.id}" of ${modulePath} needs a title and a panel.`);
    if (CORE_TABS.has(tab.id) || taken.has(tab.id)) throw new Error(`The bottom tab "${tab.id}" of ${modulePath} is already taken.`);
    taken.add(tab.id);
    tabs.push(tab);
  }
  return tabs;
}
