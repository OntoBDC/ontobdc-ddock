import type { GraphQueryComposition, GraphQueryOperators, GraphQueryReading, GraphQueryRows } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import { foldText } from '@/ontobdc/assistant/adapter/graph-query-text';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';

const itemLabel = (row: Record<string, string>): string => {
  const title = Object.values(row).find((value, at) => Object.keys(row)[at]?.endsWith('Title') && value);
  const name = Object.values(row).find((value, at) => Object.keys(row)[at]?.endsWith('Name') && value);
  const id = Object.values(row).find((value, at) => Object.keys(row)[at]?.endsWith('Id') && value);
  const first = Object.values(row)[0] ?? '';
  return title || name || id || first;
};

const MASCULINE = new Set(['problema', 'mapa', 'dia', 'sistema', 'tema', 'programa', 'clima', 'nome', 'ambiente']);

const feminine = (label: string, language: string): boolean => {
  const word = foldText(label).split(' ').at(-1) ?? '';
  if (language.toLowerCase().startsWith('en')) return false;
  if (MASCULINE.has(word)) return false;
  if (language.toLowerCase().startsWith('es')) {
    return word.endsWith('a') || word.endsWith('d') || word.endsWith('cion') || word.endsWith('dad');
  }
  return word.endsWith('a') || word.endsWith('e') || word.endsWith('cao') || word.endsWith('sao') || word.endsWith('dade') || word.endsWith('gem');
};

const pluralOf = (label: string, language: string): string => {
  const tag = language.toLowerCase();
  if (tag.startsWith('en')) {
    if (/[sxz]$/.test(label) || /(ch|sh)$/.test(label)) return `${label}es`;
    if (/[^aeiou]y$/.test(label)) return `${label.slice(0, -1)}ies`;
    return `${label}s`;
  }
  if (tag.startsWith('es')) {
    if (label.endsWith('z')) return `${label.slice(0, -1)}ces`;
    if (/[aeiouáéíóú]$/.test(label)) return `${label}s`;
    return `${label}es`;
  }
  if (label.endsWith('ão')) return `${label.slice(0, -2)}ões`;
  if (label.endsWith('m')) return `${label.slice(0, -1)}ns`;
  if (label.endsWith('l')) return `${label.slice(0, -1)}is`;
  if (/[rz]$/.test(label)) return `${label}es`;
  return `${label}s`;
};

const nounOf = (label: string, count: number, language: string): string => (count === 1 ? label : pluralOf(label, language));

const relationOf = (reading: GraphQueryReading, language: string): string => {
  if (reading.related.length === 0) return '';
  const parts = reading.related.map((item) => {
    if (item.annotation && !['annotation', 'anotacao', 'anotacion'].includes(foldText(item.label))) {
      return translate('assistant.graphQuery.annotationType', { type: item.label });
    }
    if (item.annotation) return translate('assistant.graphQuery.annotation');
    return item.label;
  });
  const joined = parts.join(translate('assistant.graphQuery.and'));
  return reading.negation
    ? translate('assistant.graphQuery.without', { relation: joined })
    : translate('assistant.graphQuery.with', { relation: joined });
};

const sentence = (reading: GraphQueryReading, operators: GraphQueryOperators, count: number, language: string): string => {
  const noun = nounOf(reading.focus.label, count === 0 ? 1 : count, language);
  const relation = relationOf(reading, language);
  if (count === 0) {
    const none = feminine(reading.focus.label, language) ? translate('assistant.graphQuery.noneFeminine') : translate('assistant.graphQuery.noneMasculine');
    return translate('assistant.graphQuery.empty', { none, noun, relation });
  }
  if (operators.count) {
    const key = count === 1 ? 'assistant.graphQuery.countOne' : 'assistant.graphQuery.countMany';
    return translate(key, { count, noun, relation });
  }
  return translate('assistant.graphQuery.found', { count, noun, relation });
};

/** The assistant reply of a graph query: one sentence built from the query, then the items that fit. */
export function graphQueryReply(
  composition: GraphQueryComposition,
  operators: GraphQueryOperators,
  rows: GraphQueryRows,
  shown: number,
): string {
  if (typeof shown !== 'number' || !Number.isFinite(shown) || shown < 1) throw new Error('The graph query has no cap of shown items.');
  if (!composition.reading) throw new Error('The graph query has no reading to answer from.');
  const language = getLocale();
  if (operators.count) {
    const count = Number(rows.rows[0]?.count ?? rows.rows[0]?.['?count'] ?? Number.NaN);
    if (!Number.isFinite(count)) throw new Error('The graph query count is not a number.');
    return sentence(composition.reading, operators, count, language);
  }
  if (rows.rows.length === 0) return sentence(composition.reading, operators, 0, language);
  const visible = rows.rows.slice(0, shown).map((row) => itemLabel(row)).filter(Boolean);
  if (visible.length === 0) throw new Error('The graph query rows have no label to show.');
  const extra = rows.rows.length - visible.length;
  const list = visible.map((item) => `• ${item}`).join('\n');
  const more = extra > 0 ? `\n${translate('assistant.graphQuery.more', { count: extra })}` : '';
  return `${sentence(composition.reading, operators, rows.rows.length, language)}\n${list}${more}`;
}

/** The clarifying question when two terms still compete. */
export function graphQueryClarify(labels: string[]): string {
  if (labels.length < 2) throw new Error('A clarifying question needs at least two terms.');
  return translate('assistant.graphQuery.clarify', { options: labels.join(', ') });
}
