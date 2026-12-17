import { getLocale } from '@/ontobdc/shared/plugin/i18n';

/** The comma and the point of a number are swapped in the languages that write the decimals with a comma, as the spreadsheet program does for a computer set to them. */
export function localizeNumber(text: string): string {
  if (getLocale().toLowerCase().startsWith('en')) return text;
  return text.replace(/[.,]/g, (mark) => (mark === '.' ? ',' : '.'));
}
