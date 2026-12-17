import type ExcelJS from 'exceljs';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import { MAX_TABLE_ROWS } from '@/ontobdc/shared/adapter/table';
import { cssColor, themeColors } from '@/ontobdc/web/adapter/workbook/colors';
import { relativeRelationships } from '@/ontobdc/web/adapter/workbook/relationships';
import { localizeNumber } from '@/ontobdc/web/adapter/workbook/number-text';
import { DEFAULT_COLUMN_WIDTH, DEFAULT_ROW_HEIGHT, type SheetCell, type SheetImage, type SheetMerge, type Workbook, type WorkbookSheet } from '@/ontobdc/web/adapter/workbook/model';

type Ssf = { format(format: string, value: number): string; is_date(format: string): boolean };

const PX_PER_POINT = 96 / 72;
/** The width, in pixels, of a column of a given number of characters of the font the spreadsheet program counts by, and the room around them. */
const columnPixels = (characters: number): number => Math.round(characters * 7 + 5);

const BORDER_WIDTH: Record<string, [number, string]> = {
  thin: [1, 'solid'], hair: [1, 'dotted'], dotted: [1, 'dotted'], dashDot: [1, 'dashed'], dashDotDot: [1, 'dashed'], dashed: [1, 'dashed'],
  medium: [2, 'solid'], mediumDashed: [2, 'dashed'], mediumDashDot: [2, 'dashed'], mediumDashDotDot: [2, 'dashed'], slantDashDot: [2, 'dashed'],
  thick: [3, 'solid'], double: [3, 'double'],
};


type Plain = string | number | boolean | Date | null;

/** What a cell holds, with the formulas taken as the value Excel calculated last, the formatted text taken as its text, and an error as its name. */
function plain(value: ExcelJS.CellValue): Plain {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value instanceof Date) return value;
  if ('richText' in value) return value.richText.map((run) => run.text).join('');
  if ('error' in value) return value.error;
  if ('hyperlink' in value) return typeof value.text === 'string' ? value.text : plain(value.text as ExcelJS.CellValue);
  if ('formula' in value || 'sharedFormula' in value) return plain((value.result ?? null) as ExcelJS.CellValue);
  throw new Error('The workbook has a cell whose value is of a kind this view does not know.');
}

/** A date as the number of days the spreadsheet program counts from 1900, which is what its formats are made for. */
const serial = (date: Date): number => date.getTime() / 86400000 + 25569;

/** The short date every workbook names as `mm-dd-yy` (its format 14), which the spreadsheet program writes in the order of the region of the computer: day first, but in English. */
const dateFormat = (format: string): string => (format !== 'mm-dd-yy' ? format : getLocale().toLowerCase().startsWith('en') ? 'm/d/yyyy' : 'dd/mm/yyyy');

function textOf(value: Plain, format: string | undefined, ssf: Ssf): { text: string; align: SheetCell['align'] } {
  if (value === null) return { text: '', align: 'left' };
  if (typeof value === 'string') return { text: value, align: value.startsWith('#') && /^#[A-Z0-9/?!]+$/.test(value) ? 'center' : 'left' };
  if (typeof value === 'boolean') return { text: value ? 'TRUE' : 'FALSE', align: 'center' };
  if (value instanceof Date) return { text: ssf.format(dateFormat(format && format !== 'General' ? format : 'm/d/yy'), serial(value)), align: 'right' };
  const code = dateFormat(format ?? 'General');
  const text = ssf.format(code, value);
  return { text: ssf.is_date(code) ? text : localizeNumber(text), align: 'right' };
}

const alignmentOf = (value: string | undefined, general: SheetCell['align']): SheetCell['align'] =>
  value === 'center' || value === 'centerContinuous' ? 'center' : value === 'right' ? 'right' : value === 'left' || value === 'fill' || value === 'justify' || value === 'distributed' ? 'left' : general;

const border = (side: Partial<ExcelJS.Border> | undefined, theme: string[]): string | null => {
  if (!side?.style) return null;
  const [width, line] = BORDER_WIDTH[side.style] ?? [1, 'solid'];
  return `${width}px ${line} ${cssColor(side.color, theme) ?? '#000000'}`;
};

/** The CSS of the style of a cell: its font, fill, alignment and borders; `borders` are the ones the range it is the first of has, when it is merged. */
function styleCss(cell: ExcelJS.Cell, borders: Partial<ExcelJS.Borders>, theme: string[], general: SheetCell['align']): { css: string; align: SheetCell['align']; wraps: boolean } {
  const rules: string[] = [];
  const { font, fill, alignment } = cell.style;
  if (font) {
    if (font.name) rules.push(`font-family:"${font.name.replace(/"/g, '')}",Arial,sans-serif`);
    if (font.size) rules.push(`font-size:${Math.round(font.size * PX_PER_POINT * 10) / 10}px`);
    if (font.bold) rules.push('font-weight:700');
    if (font.italic) rules.push('font-style:italic');
    const lines = [font.underline ? 'underline' : '', font.strike ? 'line-through' : ''].filter(Boolean);
    if (lines.length) rules.push(`text-decoration:${lines.join(' ')}`);
    const color = cssColor(font.color, theme);
    if (color) rules.push(`color:${color}`);
  }
  if (fill?.type === 'pattern' && fill.pattern === 'solid') {
    const background = cssColor(fill.fgColor, theme);
    if (background) rules.push(`background:${background}`);
  }
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const line = border(borders[side], theme);
    if (line) rules.push(`border-${side}:${line}`);
  }
  const align = alignmentOf(alignment?.horizontal, general);
  const vertical = alignment?.vertical === 'top' ? 'top' : alignment?.vertical === 'middle' ? 'middle' : 'bottom';
  rules.push(`text-align:${align}`, `vertical-align:${vertical}`);
  if (alignment?.indent) rules.push(`padding-left:${3 + alignment.indent * 9}px`);
  const wraps = alignment?.wrapText === true;
  if (wraps) rules.push('white-space:normal', 'overflow-wrap:anywhere');
  return { css: rules.join(';'), align, wraps };
}

const decodeAddress = (address: string): { row: number; column: number } => {
  const found = /^([A-Z]+)(\d+)$/.exec(address);
  if (!found) throw new Error(`The workbook has a range with the address "${address}", which is not one.`);
  let column = 0;
  for (const letter of found[1] as string) column = column * 26 + letter.charCodeAt(0) - 64;
  return { row: Number(found[2]) - 1, column: column - 1 };
};

const decodeRange = (range: string): SheetMerge => {
  const [from, to] = range.split(':');
  if (!from || !to) throw new Error(`The workbook has a merged range "${range}", which is not one.`);
  const start = decodeAddress(from);
  const end = decodeAddress(to);
  return { top: start.row, left: start.column, bottom: end.row, right: end.column };
};

const hasLook = (cell: ExcelJS.Cell): boolean => {
  const { fill, border: edges } = cell.style;
  return (fill?.type === 'pattern' && fill.pattern === 'solid') || Object.values(edges ?? {}).some((side) => Boolean((side as ExcelJS.Border | undefined)?.style));
};

const MIME: Record<string, string> = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' };

function readSheet(book: ExcelJS.Workbook, sheet: ExcelJS.Worksheet, theme: string[], ssf: Ssf): WorkbookSheet {
  const defaultColumn = sheet.properties.defaultColWidth ? columnPixels(sheet.properties.defaultColWidth) : DEFAULT_COLUMN_WIDTH;
  const defaultRow = sheet.properties.defaultRowHeight ? Math.round(sheet.properties.defaultRowHeight * PX_PER_POINT) : DEFAULT_ROW_HEIGHT;
  const merges = ((sheet.model.merges ?? []) as string[]).map(decodeRange);
  const masters = new Map<string, SheetMerge>(merges.map((merge) => [`${merge.top}:${merge.left}`, merge]));

  const rows: WorkbookSheet['rows'] = [];
  let lastRow = -1;
  let lastColumn = -1;
  const limit = Math.min(sheet.rowCount, MAX_TABLE_ROWS);
  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    const row = sheet.getRow(rowIndex + 1);
    const cells: Array<SheetCell | null> = [];
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      const column = columnNumber - 1;
      const merge = masters.get(`${rowIndex}:${column}`);
      const inside = merges.some((range) => range.top <= rowIndex && rowIndex <= range.bottom && range.left <= column && column <= range.right && !(range.top === rowIndex && range.left === column));
      if (inside) return;
      const value = plain(cell.value);
      if (value === null && !hasLook(cell) && !merge) return;
      const { text, align: general } = textOf(value, cell.numFmt, ssf);
      const corner = (r: number, c: number): ExcelJS.Cell => sheet.getCell(r + 1, c + 1);
      const borders: Partial<ExcelJS.Borders> = merge
        ? { top: cell.border?.top, left: cell.border?.left, right: corner(merge.top, merge.right).border?.right, bottom: corner(merge.bottom, merge.left).border?.bottom }
        : cell.border ?? {};
      const { css, align, wraps } = styleCss(cell, borders, theme, general);
      const next = sheet.getCell(rowIndex + 1, columnNumber + 1);
      const spills = text !== '' && !wraps && !merge && align === 'left' && plain(next.value) === null && typeof value !== 'number';
      cells[column] = { text, align, css, spills };
      if (text !== '' || hasLook(cell) || merge) {
        lastRow = Math.max(lastRow, rowIndex + (merge ? merge.bottom - merge.top : 0));
        lastColumn = Math.max(lastColumn, column + (merge ? merge.right - merge.left : 0));
      }
    });
    rows.push({ height: row.height ? Math.round(row.height * PX_PER_POINT) : defaultRow, hidden: row.hidden, cells });
  }
  rows.length = lastRow + 1;

  const pictures = sheet.getImages().map((placed) => {
    const { tl, br } = placed.range as { tl: { col: number }; br?: { col: number } };
    return Math.ceil(br ? br.col : tl.col + 1) - 1;
  });
  lastColumn = Math.max(lastColumn, ...pictures);
  const columns = Array.from({ length: lastColumn + 1 }, (_, index) => {
    const column = sheet.getColumn(index + 1);
    return { width: column.width ? columnPixels(column.width) : defaultColumn, hidden: column.hidden };
  });

  // A sheet may have no view at all (the sheet of the federation has none): it has no frozen panes.
  const view = (sheet.views as ExcelJS.WorksheetView[] | null)?.[0];
  const frozen = view?.state === 'frozen' ? { rows: view.ySplit ?? 0, columns: view.xSplit ?? 0 } : { rows: 0, columns: 0 };

  const images: SheetImage[] = [];
  const offset = (sizes: number[], position: number, rest: number): number => {
    const whole = Math.floor(position);
    let total = 0;
    for (let index = 0; index < whole; index += 1) total += sizes[index] ?? rest;
    return total + ((sizes[whole] ?? rest) * (position - whole));
  };
  const widths = columns.map((column) => (column.hidden ? 0 : column.width));
  const heights = rows.map((row) => (row.hidden ? 0 : row.height));
  for (const placed of sheet.getImages()) {
    const media = book.model.media?.find((item) => (item as { index?: number }).index === Number(placed.imageId)) ?? book.getImage(Number(placed.imageId));
    if (!media?.buffer) throw new Error(`The sheet ${sheet.name} has a picture the workbook does not hold.`);
    const { tl, br, ext } = placed.range as { tl: { col: number; row: number }; br?: { col: number; row: number }; ext?: { width: number; height: number } };
    const left = offset(widths, tl.col, defaultColumn);
    const top = offset(heights, tl.row, defaultRow);
    const width = br ? offset(widths, br.col, defaultColumn) - left : (ext?.width ?? 0);
    const height = br ? offset(heights, br.row, defaultRow) - top : (ext?.height ?? 0);
    const bytes = media.buffer instanceof Uint8Array ? media.buffer : new Uint8Array(media.buffer as ArrayBuffer);
    images.push({ left, top, width, height, bytes, type: MIME[(media.extension ?? '').toLowerCase()] ?? 'image/png' });
  }

  return {
    name: sheet.name,
    tabColor: cssColor(sheet.properties.tabColor, theme),
    showGridLines: view?.showGridLines !== false,
    columns,
    rows,
    merges: merges.filter((merge) => merge.top <= lastRow && merge.left <= lastColumn),
    frozen,
    images,
    truncated: (sheet.lastRow?.number ?? 0) > limit,
  };
}

/** The sheets of an `.xlsx` workbook, with the look their cells have: fonts, fills, borders, alignments, merged cells, sizes, formats of numbers and pictures. The hidden sheets are left out. */
export async function readXlsx(file: File): Promise<Workbook> {
  const [{ default: Excel }, SheetJS] = await Promise.all([import('exceljs'), import('xlsx')]);
  const book = new Excel.Workbook();
  await book.xlsx.load(await relativeRelationships(await file.arrayBuffer()));
  const themes = (book as unknown as { _themes?: Record<string, string> })._themes ?? {};
  const xml = themes.theme1;
  if (!xml) throw new Error(`The workbook ${file.name} has no theme.`);
  const theme = themeColors(xml);
  const visible = book.worksheets.filter((sheet) => sheet.state === 'visible');
  if (visible.length === 0) throw new Error(`The workbook ${file.name} has no sheet to show.`);
  return { sheets: visible.map((sheet) => readSheet(book, sheet, theme, SheetJS.SSF as unknown as Ssf)) };
}
