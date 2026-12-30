import { foldText } from '@/ontobdc/assistant/adapter/graph-query-text';
import type { GraphQueryOperators } from '@/ontobdc/assistant/domain/model/graph-query-turn';

/** The phrase lists of the operators, by language. */
export type OperatorPhrases = {
  count: string[];
  negation: string[];
  greater: string[];
  less: string[];
  greaterOrEqual: string[];
  lessOrEqual: string[];
  orderAsc: string[];
  orderDesc: string[];
  recent: string[];
  limit: string[];
};

const NUMBER = /(?:^|\s)(\d+(?:[.,]\d+)?)(?:\s|$)/;

const hasPhrase = (folded: string, phrases: string[]): boolean =>
  phrases.some((phrase) => {
    const needle = foldText(phrase);
    return needle.length > 0 && (` ${folded} `).includes(` ${needle} `);
  });

const firstNumber = (folded: string): number | null => {
  const match = NUMBER.exec(` ${folded} `);
  if (!match) return null;
  const value = Number(match[1].replace(',', '.'));
  return Number.isFinite(value) ? value : null;
};

/**
 * The operators a question asks for, from the phrase lists of its language.
 * The lists are data: a language with no list is an error, never an empty guess.
 */
export function detectOperators(text: string, phrases: OperatorPhrases): GraphQueryOperators {
  if (!text.trim()) throw new Error('A question with no text has no operators.');
  for (const [name, list] of Object.entries(phrases)) {
    if (!Array.isArray(list) || list.length === 0 || list.some((item) => typeof item !== 'string' || !item.trim())) {
      throw new Error(`The graph query has no phrases for the operator ${name}.`);
    }
  }
  const folded = foldText(text);
  const number = firstNumber(folded);
  let comparison: GraphQueryOperators['comparison'] = null;
  if (number !== null) {
    if (hasPhrase(folded, phrases.greaterOrEqual)) comparison = { op: 'ge', value: number };
    else if (hasPhrase(folded, phrases.lessOrEqual)) comparison = { op: 'le', value: number };
    else if (hasPhrase(folded, phrases.greater)) comparison = { op: 'gt', value: number };
    else if (hasPhrase(folded, phrases.less)) comparison = { op: 'lt', value: number };
  }
  const recent = hasPhrase(folded, phrases.recent);
  const order = recent || hasPhrase(folded, phrases.orderDesc) ? 'desc' : hasPhrase(folded, phrases.orderAsc) ? 'asc' : null;
  const limit = hasPhrase(folded, phrases.limit) && number !== null ? Math.max(1, Math.floor(number)) : recent ? 1 : null;
  return {
    count: hasPhrase(folded, phrases.count),
    negation: hasPhrase(folded, phrases.negation),
    comparison,
    order,
    limit,
    recent,
  };
}

/** Every operator phrase, so linking can take them out of the question. */
export function operatorPhraseList(phrases: OperatorPhrases): string[] {
  return Object.values(phrases).flat();
}
