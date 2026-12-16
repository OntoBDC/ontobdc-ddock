import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';

/**
 * Another way an addon shows a file in its tab, beside the one the core gives it: a file in the `plugin/file-view` folder of an addon
 * exports one as its default; taking the file away takes the view away. The tab of a file that has views of addons offers a switch
 * between its own view and them, and keeps the one the person chose while the tab is open.
 */
export type FileView = {
  /** Unique among the views of the addons; it is the `data-view` of the button of the switch. */
  id: string;
  /** The extensions of the files the view is for, in lower case and with no dot, such as `xlsx`. */
  extensions: readonly string[];
  /** What the button of the switch shows. */
  label: MessageKey;
  /** Draws the view of the file, by its path in the container, in `element`; may return what releases it. It runs again each time the file is read again. */
  render(item: string, element: HTMLElement): Promise<(() => void) | void> | (() => void) | void;
};

const modules = import.meta.glob<FileView>('@/addon/*/ddock/plugin/file-view/*.ts', { eager: true, import: 'default' });

/** The views of the addons for the file with this path, in the order of their files. */
export function fileViews(path: string): FileView[] {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  const views: FileView[] = [];
  const taken = new Set<string>();
  for (const modulePath of Object.keys(modules).sort()) {
    const view = modules[modulePath];
    if (!view || typeof view.id !== 'string' || !view.id) throw new Error(`The file view of ${modulePath} does not export a view as its default.`);
    if (taken.has(view.id)) throw new Error(`The file view "${view.id}" of ${modulePath} is already taken.`);
    if (!Array.isArray(view.extensions) || view.extensions.length === 0) throw new Error(`The file view "${view.id}" of ${modulePath} does not say the extensions it is for.`);
    taken.add(view.id);
    if (view.extensions.includes(extension)) views.push(view);
  }
  return views;
}
