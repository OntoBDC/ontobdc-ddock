/** What a workbook is, for drawing it as the spreadsheet program does: the sheets, each with its columns, rows, merged cells and the images over it. */

/** The text a cell shows, which side it is aligned to when its format does not say, and the CSS of its style (empty when it has none). */
export type SheetCell = {
  text: string;
  /** The alignment the cell gets without one chosen: numbers and dates to the right, truth values and errors to the center, text to the left. */
  align: 'left' | 'center' | 'right';
  css: string;
  /** Text that is not wrapped and starts at the left, which runs over the empty cells next to it. */
  spills: boolean;
};

export type SheetColumn = { width: number; hidden: boolean };

export type SheetRow = { height: number; hidden: boolean; cells: Array<SheetCell | null> };

/** A range of cells that is one, by the index of its rows and columns, the first being 0. */
export type SheetMerge = { top: number; left: number; bottom: number; right: number };

/** A picture over the sheet: where it starts and how big it is, in pixels from the first cell, and its bytes. */
export type SheetImage = { left: number; top: number; width: number; height: number; bytes: Uint8Array; type: string };

export type WorkbookSheet = {
  name: string;
  /** The color of the tab at the foot of the workbook, as CSS; none when the sheet has none. */
  tabColor: string | null;
  showGridLines: boolean;
  columns: SheetColumn[];
  rows: SheetRow[];
  merges: SheetMerge[];
  /** How many rows and columns, from the first, stay in sight when the sheet is scrolled. */
  frozen: { rows: number; columns: number };
  images: SheetImage[];
  /** Whether the sheet has more rows than the ones drawn: a sheet this long would freeze the page. */
  truncated: boolean;
};

export type Workbook = { sheets: WorkbookSheet[] };

/** The width of a column that has none of its own, and the height of a row, as the spreadsheet program draws them, in pixels. */
export const DEFAULT_COLUMN_WIDTH = 64;
export const DEFAULT_ROW_HEIGHT = 20;
