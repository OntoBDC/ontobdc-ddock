import { MAX_TABLE_ROWS } from '@/ontobdc/shared/adapter/table';
import { localizeNumber } from '@/ontobdc/web/adapter/workbook/number-text';
import { DEFAULT_COLUMN_WIDTH, DEFAULT_ROW_HEIGHT, type SheetCell, type Workbook } from '@/ontobdc/web/adapter/workbook/model';

/**
 * The sheets of an `.xls` workbook, the binary format of old Excel. The free library that reads it gives the text of each cell as the format of the cell makes it, the
 * merged cells, the sizes and the fill of a cell, and does not give its font, its alignment or its borders: the sheets have those they have.
 */
export async function readXls(file: File): Promise<Workbook> {
  const SheetJS = await import('xlsx');
  const book = SheetJS.read(await file.arrayBuffer(), { type: 'array', cellStyles: true });
  const sheets = book.SheetNames.filter((_, index) => !book.Workbook?.Sheets?.[index]?.Hidden).map((name) => {
    const sheet = book.Sheets[name];
    if (!sheet) throw new Error(`The workbook ${file.name} has no sheet "${name}".`);
    const range = sheet['!ref'] ? SheetJS.utils.decode_range(sheet['!ref']) : null;
    const columnCount = range ? range.e.c + 1 : 0;
    const totalRows = range ? range.e.r + 1 : 0;
    const rowCount = Math.min(totalRows, MAX_TABLE_ROWS);
    const rows = Array.from({ length: rowCount }, (_, rowIndex) => {
      const info = sheet['!rows']?.[rowIndex];
      const cells: Array<SheetCell | null> = [];
      for (let column = 0; column < columnCount; column += 1) {
        const cell = sheet[SheetJS.utils.encode_cell({ r: rowIndex, c: column })];
        if (!cell || cell.v === undefined || cell.v === null) continue;
        const text = cell.t === 'n' && !SheetJS.SSF.is_date(String(cell.z ?? 'General')) ? localizeNumber(String(cell.w ?? cell.v)) : String(cell.w ?? cell.v);
        const style = cell.s as { patternType?: string; fgColor?: { rgb?: string } } | undefined;
        const background = style?.patternType === 'solid' && style.fgColor?.rgb ? `background:#${style.fgColor.rgb.slice(-6)}` : '';
        const align = cell.t === 'n' ? 'right' : cell.t === 'b' || cell.t === 'e' ? 'center' : 'left';
        const next = sheet[SheetJS.utils.encode_cell({ r: rowIndex, c: column + 1 })];
        const spills = align === 'left' && (!next || next.v === undefined || next.v === null);
        cells[column] = { text, align, css: [background, `text-align:${align}`, 'vertical-align:bottom'].filter(Boolean).join(';'), spills };
      }
      return { height: info?.hpx ? Math.round(info.hpx) : DEFAULT_ROW_HEIGHT, hidden: Boolean(info?.hidden), cells };
    });
    const columns = Array.from({ length: columnCount }, (_, column) => {
      const info = sheet['!cols']?.[column];
      return { width: info?.wpx ? Math.round(info.wpx) : DEFAULT_COLUMN_WIDTH, hidden: Boolean(info?.hidden) };
    });
    const merges = (sheet['!merges'] ?? []).map((merge) => ({ top: merge.s.r, left: merge.s.c, bottom: merge.e.r, right: merge.e.c }));
    return { name, tabColor: null, showGridLines: true, columns, rows, merges, frozen: { rows: 0, columns: 0 }, images: [], truncated: totalRows > rowCount };
  });
  if (sheets.length === 0) throw new Error(`The workbook ${file.name} has no sheet to show.`);
  return { sheets };
}
