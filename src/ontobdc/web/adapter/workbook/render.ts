import { translate } from '@/ontobdc/shared/plugin/i18n';
import { DEFAULT_COLUMN_WIDTH, type SheetCell, type Workbook, type WorkbookSheet } from '@/ontobdc/web/adapter/workbook/model';

/** The height of the row of the letters of the columns, and the width of the column of the numbers of the rows, as the spreadsheet program draws them, in pixels. */
const HEAD_HEIGHT = 22;
const GUTTER_WIDTH = 44;

const letters = (index: number): string => {
  let name = '';
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + ((rest - 1) % 26)) + name;
  return name;
};

/** The table of a sheet, and the layer of its pictures, which are over it. Returns them with what frees the pictures. */
function drawSheet(sheet: WorkbookSheet): { element: HTMLElement; release: () => void } {
  const classes = new Map<string, string>();
  const style = document.createElement('style');
  const classOf = (css: string): string => {
    let name = classes.get(css);
    if (!name) {
      name = `xc${classes.size}`;
      classes.set(css, name);
      style.append(`.xlsx-grid td.${name}{${css}}\n`);
    }
    return name;
  };

  const visibleColumns = sheet.columns.map((column, index) => ({ column, index })).filter(({ column }) => !column.hidden);
  const table = document.createElement('table');
  table.className = `xlsx-grid${sheet.showGridLines ? ' xlsx-gridlines' : ''}`;
  table.style.width = `${GUTTER_WIDTH + visibleColumns.reduce((total, { column }) => total + column.width, 0)}px`;

  const group = table.appendChild(document.createElement('colgroup'));
  group.appendChild(document.createElement('col')).style.width = `${GUTTER_WIDTH}px`;
  for (const { column } of visibleColumns) group.appendChild(document.createElement('col')).style.width = `${column.width || DEFAULT_COLUMN_WIDTH}px`;

  // Where the frozen columns and rows stick: after the heads, and after each other.
  const leftOf = new Map<number, number>();
  let left = GUTTER_WIDTH;
  for (const { column, index } of visibleColumns) {
    if (index < sheet.frozen.columns) leftOf.set(index, left);
    left += column.width;
  }
  // A row grows to fit its text, so where the frozen rows stick is measured once the table is laid out, not added up from the heights the file declares.
  const frozenLines: Array<{ line: HTMLTableRowElement; stuck: HTMLElement[] }> = [];

  const head = table.createTHead().insertRow();
  head.style.height = `${HEAD_HEIGHT}px`;
  const corner = document.createElement('th');
  corner.className = 'xlsx-head xlsx-corner';
  head.appendChild(corner);
  for (const { index } of visibleColumns) {
    const cell = document.createElement('th');
    cell.className = 'xlsx-head xlsx-col-head';
    cell.textContent = letters(index);
    if (leftOf.has(index)) {
      cell.style.left = `${leftOf.get(index)}px`;
      cell.classList.add('xlsx-frozen-head');
    }
    head.appendChild(cell);
  }

  // A merged range is drawn by the cell at its start, over the rows and columns of it that are not hidden, and the cells it covers are not drawn.
  const starts = new Map<string, { rowspan: number; colspan: number }>();
  const covered = new Set<string>();
  for (const merge of sheet.merges) {
    const rowspan = sheet.rows.slice(merge.top, merge.bottom + 1).filter((row) => !row.hidden).length;
    const colspan = sheet.columns.slice(merge.left, merge.right + 1).filter((column) => !column.hidden).length;
    if (rowspan === 0 || colspan === 0) continue;
    starts.set(`${merge.top}:${merge.left}`, { rowspan, colspan });
    for (let row = merge.top; row <= merge.bottom; row += 1) {
      for (let column = merge.left; column <= merge.right; column += 1) if (row !== merge.top || column !== merge.left) covered.add(`${row}:${column}`);
    }
  }

  const body = table.createTBody();
  sheet.rows.forEach((row, rowIndex) => {
    if (row.hidden) return;
    const line = body.insertRow();
    line.style.height = `${row.height}px`;
    const frozenRow = rowIndex < sheet.frozen.rows;
    const stuck: HTMLElement[] = [];
    if (frozenRow) frozenLines.push({ line, stuck });
    const number = document.createElement('th');
    number.className = 'xlsx-head xlsx-row-head';
    number.textContent = String(rowIndex + 1);
    if (frozenRow) {
      stuck.push(number);
      number.classList.add('xlsx-frozen-head');
    }
    line.appendChild(number);
    for (const { index } of visibleColumns) {
      const key = `${rowIndex}:${index}`;
      if (covered.has(key)) continue;
      const cell: SheetCell | null | undefined = row.cells[index];
      const td = line.insertCell();
      const span = starts.get(key);
      if (span) {
        td.rowSpan = span.rowspan;
        td.colSpan = span.colspan;
      }
      if (cell) {
        td.className = classOf(cell.css);
        td.textContent = cell.text;
        if (cell.spills) td.classList.add('xlsx-spill');
      }
      const frozenLeft = leftOf.get(index);
      if (frozenRow || frozenLeft !== undefined) {
        // A frozen cell with no look of its own is not painted over what scrolls under it unless it has an outline (the browser leaves the text of the cells beneath showing at its edge).
        if (td.className === '') td.classList.add('xlsx-bare');
        td.classList.add('xlsx-frozen', frozenRow && frozenLeft !== undefined ? 'xlsx-frozen-both' : frozenRow ? 'xlsx-frozen-row' : 'xlsx-frozen-column');
        if (frozenRow) stuck.push(td);
        if (frozenLeft !== undefined) td.style.left = `${frozenLeft}px`;
      }
    }
  });

  const element = document.createElement('div');
  element.className = 'xlsx-sheet';
  element.append(style, table);

  if (frozenLines.length > 0) {
    const stick = () => {
      for (const { line, stuck } of frozenLines) for (const cell of stuck) cell.style.top = `${line.offsetTop}px`;
    };
    new ResizeObserver(stick).observe(table);
  }

  const urls: string[] = [];
  if (sheet.images.length > 0) {
    const layer = document.createElement('div');
    layer.className = 'xlsx-images';
    for (const image of sheet.images) {
      const picture = document.createElement('img');
      const url = URL.createObjectURL(new Blob([image.bytes as BlobPart], { type: image.type }));
      urls.push(url);
      picture.src = url;
      picture.alt = '';
      Object.assign(picture.style, { left: `${GUTTER_WIDTH + image.left}px`, top: `${HEAD_HEIGHT + image.top}px`, width: `${image.width}px`, height: `${image.height}px` });
      layer.appendChild(picture);
    }
    element.appendChild(layer);
  }
  if (sheet.truncated) {
    const note = document.createElement('p');
    note.className = 'file-status';
    note.textContent = translate('file.rowsTruncated', { count: sheet.rows.length });
    element.appendChild(note);
  }
  return { element, release: () => urls.forEach((url) => URL.revokeObjectURL(url)) };
}

/** The sheet each tab shows, by the path of its file: a tab drawn again keeps the sheet the person chose. */
const chosen = new Map<string, string>();

/**
 * Draws a workbook as the spreadsheet program does, read-only: the sheet with the look of its cells (fonts, fills, borders, merged cells, sizes, pictures), the letters
 * of the columns and the numbers of the rows, and the tabs of the sheets at the foot. Returns the element and what frees it.
 */
export function renderWorkbook(workbook: Workbook, item: string): { element: HTMLElement; release: () => void } {
  const element = document.createElement('div');
  element.className = 'xlsx-workbook';
  const scroll = document.createElement('div');
  scroll.className = 'xlsx-scroll';
  const tabs = document.createElement('div');
  tabs.className = 'xlsx-tabs';
  tabs.setAttribute('role', 'tablist');
  element.append(scroll, tabs);

  const drawn = new Map<string, { element: HTMLElement; release: () => void }>();
  const buttons = new Map<string, HTMLButtonElement>();
  const show = (name: string): void => {
    const sheet = workbook.sheets.find((candidate) => candidate.name === name);
    if (!sheet) throw new Error(`The workbook ${item} has no sheet "${name}".`);
    chosen.set(item, name);
    let view = drawn.get(name);
    if (!view) {
      view = drawSheet(sheet);
      drawn.set(name, view);
    }
    scroll.replaceChildren(view.element);
    buttons.forEach((button, key) => button.setAttribute('aria-selected', String(key === name)));
  };
  for (const sheet of workbook.sheets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'xlsx-tab';
    button.setAttribute('role', 'tab');
    button.textContent = sheet.name;
    if (sheet.tabColor) button.style.setProperty('--tab-color', sheet.tabColor);
    button.addEventListener('click', () => show(sheet.name));
    buttons.set(sheet.name, button);
    tabs.appendChild(button);
  }
  const wanted = chosen.get(item);
  show(wanted !== undefined && buttons.has(wanted) ? wanted : (workbook.sheets[0] as WorkbookSheet).name);
  return { element, release: () => drawn.forEach((view) => view.release()) };
}
