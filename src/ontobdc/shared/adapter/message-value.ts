const XSD = 'http://www.w3.org/2001/XMLSchema#';

/** The datatypes whose values are whole numbers, with the lowest value each takes; none when it takes any. */
const WHOLE: Readonly<Record<string, number | null>> = {
  integer: null, int: null, long: null, short: null, byte: null, negativeInteger: null, nonPositiveInteger: null,
  nonNegativeInteger: 0, unsignedLong: 0, unsignedInt: 0, unsignedShort: 0, unsignedByte: 0, positiveInteger: 1,
};
const FRACTIONAL = ['decimal', 'double', 'float'];

const pad = (value: number): string => String(value).padStart(2, '0');

/** An example of a value of the datatype, shown when what was written is not one. */
const EXAMPLES: Readonly<Record<string, string>> = {
  [`${XSD}dateTime`]: '2026-11-30 14:30',
  [`${XSD}date`]: '2026-11-30',
  [`${XSD}time`]: '14:30',
  [`${XSD}boolean`]: 'true',
};

/** Whether a value of the datatype can be written with a message: a date or time, a number or a yes or no. */
export function isWritableDatatype(datatype: string): boolean {
  const name = datatype.startsWith(XSD) ? datatype.slice(XSD.length) : '';
  return datatype in EXAMPLES || name in WHOLE || FRACTIONAL.includes(name);
}

/** An example of a value of the datatype. */
export function exampleOf(datatype: string): string {
  const name = datatype.startsWith(XSD) ? datatype.slice(XSD.length) : '';
  return EXAMPLES[datatype] ?? (name in WHOLE ? '42' : '3.5');
}

/** A date, as the year, the month and the day, when it exists in the calendar. */
function calendarDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}` : null;
}

/** The time of day as `HH:MM:SS` when it is one. */
function clock(hour: number, minute: number, second: number): string | null {
  return hour < 24 && minute < 60 && second < 60 ? `${pad(hour)}:${pad(minute)}:${pad(second)}` : null;
}

/** The day, in `YYYY-MM-DD` or `DD/MM/YYYY`, as `YYYY-MM-DD`; none when it is neither or does not exist. */
function dayOf(text: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  return local ? calendarDate(Number(local[3]), Number(local[2]), Number(local[1])) : null;
}

/** The time, as `HH:MM` or `HH:MM:SS`, as `HH:MM:SS`; none when it is neither. */
function timeOf(text: string): string | null {
  const parts = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  return parts ? clock(Number(parts[1]), Number(parts[2]), Number(parts[3] ?? 0)) : null;
}

/**
 * The value a text says for a datatype, in the form the data source keeps it, or none when the text is not one: a date and
 * time as `YYYY-MM-DDTHH:MM:SS`, a date as `YYYY-MM-DD`, a time as `HH:MM:SS`, a number with a point, a yes or no as `true`
 * or `false`. A date is written `YYYY-MM-DD` or `DD/MM/YYYY`.
 */
export function valueOfText(datatype: string, text: string): string | null {
  const name = datatype.startsWith(XSD) ? datatype.slice(XSD.length) : '';
  if (datatype === `${XSD}date`) return dayOf(text);
  if (datatype === `${XSD}time`) return timeOf(text);
  if (datatype === `${XSD}dateTime`) {
    const parts = /^(\S+)(?:[ T](\S+))?$/.exec(text);
    if (!parts) return null;
    const day = dayOf(parts[1]);
    const time = parts[2] === undefined ? '00:00:00' : timeOf(parts[2]);
    return day && time ? `${day}T${time}` : null;
  }
  if (datatype === `${XSD}boolean`) {
    const word = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (['true', 'yes', 'sim', 'si', '1'].includes(word)) return 'true';
    return ['false', 'no', 'nao', '0'].includes(word) ? 'false' : null;
  }
  if (name in WHOLE) {
    if (!/^[+-]?\d+$/.test(text)) return null;
    const number = Number(text);
    const lowest = WHOLE[name];
    if (lowest !== null && number < lowest) return null;
    if (name === 'negativeInteger' && number >= 0) return null;
    if (name === 'nonPositiveInteger' && number > 0) return null;
    return String(number);
  }
  if (FRACTIONAL.includes(name)) {
    const number = text.replace(',', '.');
    return /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(number) ? String(Number(number)) : null;
  }
  return null;
}
