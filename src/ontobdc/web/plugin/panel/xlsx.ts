import readXlsxFile from 'read-excel-file/browser';
import { fileViews } from '@/ontobdc/shared/adapter/file-views';
import { makeFilePanel } from '@/ontobdc/shared/adapter/file-panel';
import { renderTable } from '@/ontobdc/shared/adapter/table';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const cellText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toLocaleString();
  return String(value);
};

/** The view each tab shows, by the path of its file: a tab drawn again keeps the view the person chose. */
const chosen = new Map<string, string>();
const WORKBOOK_VIEW = 'workbook';

type Sheet = { sheet: string; data: unknown[][] };

/** The sheets of a workbook, read by the format of the file: `.xls` is the binary format of old Excel, which `read-excel-file` does not read. */
const readSheets = async (file: File, item: string): Promise<Sheet[]> => {
  if (!item.toLowerCase().endsWith('.xls')) return readXlsxFile(file);
  const SheetJS = await import('xlsx');
  const book = SheetJS.read(await file.arrayBuffer(), { type: 'array' });
  return book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    if (!sheet) throw new Error(`The workbook ${item} has no sheet "${name}".`);
    return { sheet: name, data: SheetJS.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false }).map((row) => Array.from(row)) };
  });
};

/**
 * Content of an Excel (.xlsx or .xls) tab, read-only; the Dockview panel id is
 * `xlsx:<path>`. Each sheet of the workbook is a table, the first row is its
 * header, and formulas show the value last calculated by Excel. When the addons
 * have views for the file (`file-views.ts`) the tab has a switch between the
 * workbook and them. Closing the tab publishes `presentation.main.xlsx.closed` with the path.
 */
export default makeFilePanel({
  prefix: 'xlsx',
  className: 'xlsx-panel',
  closedEvent: 'presentation.main.xlsx.closed',
  render: async (file, element, item) => {
    const sheets = await readSheets(file, item);
    const tables = sheets.map((sheet) => sheet.data.map((row) => row.map(cellText)));

    const workbook = document.createElement('div');
    workbook.className = 'xlsx-workbook';
    const body = document.createElement('div');
    const show = (index: number): void => body.replaceChildren(renderTable(tables[index] ?? []));
    if (sheets.length > 1) {
      const picker = document.createElement('select');
      picker.className = 'xlsx-sheets';
      sheets.forEach((sheet, index) => picker.add(new Option(sheet.sheet, String(index))));
      picker.addEventListener('change', () => show(Number(picker.value)));
      workbook.appendChild(picker);
    }
    workbook.appendChild(body);
    show(0);

    const views = fileViews(item);
    if (views.length === 0) {
      element.appendChild(workbook);
      return;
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
    };
  },
});
