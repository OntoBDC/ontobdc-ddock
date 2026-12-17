import { fileViews } from '@/ontobdc/shared/adapter/file-views';
import { makeFilePanel } from '@/ontobdc/shared/adapter/file-panel';
import { translate } from '@/ontobdc/shared/plugin/i18n';
import { readXlsx } from '@/ontobdc/web/adapter/workbook/read-xlsx';
import { readXls } from '@/ontobdc/web/adapter/workbook/read-xls';
import { renderWorkbook } from '@/ontobdc/web/adapter/workbook/render';

/** The view each tab shows, by the path of its file: a tab drawn again keeps the view the person chose. */
const chosen = new Map<string, string>();
const WORKBOOK_VIEW = 'workbook';

/**
 * Content of an Excel (.xlsx or .xls) tab, read-only; the Dockview panel id is
 * `xlsx:<path>`. The workbook is drawn as Excel does (the look of the cells, the letters of the
 * columns and the numbers of the rows, and the tabs of the sheets at the foot), and formulas show
 * the value last calculated by Excel; an `.xls` has no more than the values, the sizes and the fills. When the addons
 * have views for the file (`file-views.ts`) the tab has a switch between the
 * workbook and them. Closing the tab publishes `presentation.main.xlsx.closed` with the path.
 */
export default makeFilePanel({
  prefix: 'xlsx',
  className: 'xlsx-panel',
  closedEvent: 'presentation.main.xlsx.closed',
  render: async (file, element, item) => {
    const workbookData = await (item.toLowerCase().endsWith('.xls') ? readXls(file) : readXlsx(file));
    const drawn = renderWorkbook(workbookData, item);
    const workbook = drawn.element;

    const views = fileViews(item);
    if (views.length === 0) {
      element.appendChild(workbook);
      return drawn.release;
    }

    const switcher = document.createElement('div');
    switcher.className = 'file-views';
    switcher.setAttribute('role', 'tablist');
    const content = document.createElement('div');
    content.className = 'file-view-content';
    const buttons = new Map<string, HTMLButtonElement>();
    let release: (() => void) | void;
    let current = 0;
    const choose = async (id: string): Promise<void> => {
      const mine = ++current;
      release?.();
      release = undefined;
      chosen.set(item, id);
      buttons.forEach((button, key) => button.setAttribute('aria-selected', String(key === id)));
      if (id === WORKBOOK_VIEW) {
        content.replaceChildren(workbook);
        return;
      }
      const view = views.find((candidate) => candidate.id === id);
      if (!view) throw new Error(`The file view "${id}" is not one of the views of ${item}.`);
      const holder = document.createElement('div');
      holder.className = 'file-view';
      content.replaceChildren(holder);
      const released = await view.render(item, holder);
      if (mine !== current) {
        released?.();
        return;
      }
      release = released;
    };
    for (const [id, label] of [[WORKBOOK_VIEW, translate('file.view.workbook')], ...views.map((view) => [view.id, translate(view.label)] as const)] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'file-view-button';
      button.dataset.view = id;
      button.setAttribute('role', 'tab');
      button.textContent = label;
      button.addEventListener('click', () => void choose(id));
      buttons.set(id, button);
      switcher.appendChild(button);
    }
    element.append(switcher, content);
    const wanted = chosen.get(item);
    await choose(wanted !== undefined && buttons.has(wanted) ? wanted : WORKBOOK_VIEW);

    return () => {
      current += 1;
      release?.();
      drawn.release();
    };
  },
});
