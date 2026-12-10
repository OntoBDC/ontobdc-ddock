import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';

/**
 * An entry an addon puts in the ⋯ menu of a file of the explorer. A file in the `plugin/file-action` folder of an addon exports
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
  /** Whether the entry is in the menu of the file with this path in the container. */
  applies: (path: string) => boolean;
};

/** The entries of the core, which an action of an addon cannot take the name of. */
const CORE_ACTIONS: ReadonlySet<string> = new Set(['open', 'open-original', 'reload', 'relate', 'rename', 'delete']);

const modules = import.meta.glob<FileAction>('@/addon/*/ddock/plugin/file-action/*.ts', { eager: true, import: 'default' });

/** The entries the addons put in the menu of the file with this path, in the order of their files. */
export function fileActions(path: string): FileAction[] {
  const actions: FileAction[] = [];
  for (const modulePath of Object.keys(modules).sort()) {
    const action = modules[modulePath];
    if (!action || typeof action.id !== 'string' || !action.id) throw new Error(`The file action of ${modulePath} does not export an action as its default.`);
    if (CORE_ACTIONS.has(action.id) || actions.some((other) => other.id === action.id)) throw new Error(`The file action "${action.id}" of ${modulePath} is already taken.`);
    if (action.applies(path)) actions.push(action);
  }
  return actions;
}
