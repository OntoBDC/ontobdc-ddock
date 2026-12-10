/** The parts of a date a message writes out, in the language of the person: `{ weekday: 'terça-feira', day: '29', month: 'novembro', year: '2026' }`. */
export type DateInWords = { weekday: string; day: string; month: string; year: string };

/** The date as its parts, the weekday and the month by their names in the `locale`, as the browser knows them. */
export function dateInWords(date: Date, locale: string): DateInWords {
  const part = (options: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(locale, options).format(date);
  return {
    weekday: part({ weekday: 'long' }),
    day: part({ day: 'numeric' }),
    month: part({ month: 'long' }),
    year: part({ year: 'numeric' }),
  };
}
