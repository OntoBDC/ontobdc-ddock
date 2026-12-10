import { Config } from '@/ontobdc/shared/adapter/config';

/**
 * What the application calls a container, with the articles it is used with: a message writes `{kind}` for the word and
 * `{the_kind}`, `{a_kind}`, `{of_the_kind}`… for the word with the article it takes there. The brand gives them all in its config
 * (`lang.containerKind.<language>`), because the article follows the gender of the word, and `{o}` is the vowel that ends the
 * words that agree with it: `abert{o}`.
 */
export const KIND_FORMS = [
  'kind', 'kinds', 'the_kind', 'the_kinds', 'a_kind', 'of_the_kind', 'in_the_kind', 'to_the_kind', 'by_the_kind',
  'no_kind', 'this_kind', 'in_this_kind', 'o',
] as const;

/** The forms that stay blank in a language that has no gender. */
const MAY_BE_BLANK = ['o'] as const;

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Every form a message may write, in the language: the ones the config gives, the same with a capital for a message that starts
 * with them (`{The_kind}`), and `{KIND}` for one written all in capitals.
 */
export function containerKindForms(language: string): Record<string, string> {
  const given = Config.noun('containerKind', language, KIND_FORMS, MAY_BE_BLANK);
  const forms: Record<string, string> = { ...given, KIND: given.kind.toUpperCase() };
  for (const [name, text] of Object.entries(given)) if (name !== 'o') forms[capitalized(name)] = capitalized(text);
  return forms;
}
