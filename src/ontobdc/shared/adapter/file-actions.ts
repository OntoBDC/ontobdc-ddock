import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';

/**
 * An entry an addon puts in the ⋯ menu of a file, in the panels it says. A file in the `plugin/file-action` folder of an addon exports
 * one as its default; taking the file away takes the entry away. The entry publishes `presentation.explorer.file.action.requested`
 * with the `id` of the action and the path of the file: what that asks for is up to the listeners of the addon.
 */
export type FileAction = {
  /** Unique among the actions of the addons, and different from the entries of the core; it is the `data-action` of the entry. */
  id: string;
  /** The SVG markup of a small outline icon shown at the left of the label. */
  icon?: string;
  /** What the entry shows. */
  label: MessageKey;
  /** The panels that have the entry in the menu of their files, by the name each asks for its entries with: `EXPLORER_PANEL` (`file-action-panel.ts`) for the explorer. */
  panels: readonly string[];
  /** Whether the entry is in the menu of the file with this path in the container. */
  applies: (path: string) => boolean;
  /** The reason the entry is shown disabled for the file, when it cannot be used on it now; none when it can. */
  unavailable?: (path: string) => MessageKey | undefined;
};

/** The entries of the core, which an action of an addon cannot take the name of. */
const CORE_ACTIONS: ReadonlySet<string> = new Set(['open', 'open-original', 'download', 'reload', 'relate', 'rename', 'delete']);

const modules = import.meta.glob<FileAction>('@/addon/*/ddock/plugin/file-action/*.ts', { eager: true, import: 'default' });

/** The entries the addons put in the menu of the file with this path in the panel that asks (by its name), in the order of their files. */
export function fileActions(path: string, panel: string): FileAction[] {
  const actions: FileAction[] = [];
  const taken = new Set<string>();
  for (const modulePath of Object.keys(modules).sort()) {
    const action = modules[modulePath];
    if (!action || typeof action.id !== 'string' || !action.id) throw new Error(`The file action of ${modulePath} does not export an action as its default.`);
    if (CORE_ACTIONS.has(action.id) || taken.has(action.id)) throw new Error(`The file action "${action.id}" of ${modulePath} is already taken.`);
    if (!Array.isArray(action.panels) || action.panels.length === 0) throw new Error(`The file action "${action.id}" of ${modulePath} does not say the panels it is in.`);
    taken.add(action.id);
    if (action.panels.includes(panel) && action.applies(path)) actions.push(action);
  }
  return actions;
}
