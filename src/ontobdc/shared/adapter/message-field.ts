import { nameIn, type Facade, type FacadeField } from '@/ontobdc/shared/adapter/facade-labels';
import { exampleOf, isWritableDatatype, valueOfText } from '@/ontobdc/shared/adapter/message-value';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import type { EntityField } from '@/ontobdc/shared/domain/model/entity';

/** What a change of a field by a message is called while the assistant works on it: the same for the message and for the save that ends it. */
export const fieldThinkingId = (entityId: string): string => `message-field:${entityId}`;

/** What a message starts with to say that it is a field of the entity that is open, followed by the value: `#title New name`. */
export const FIELD_PREFIX = '#';

/** Whether the message is the change of a field: the prefix is its first character, once the blanks around it are taken out; a `#` anywhere else is only text. */
export const isFieldMessage = (text: string): boolean => text.trim().startsWith(FIELD_PREFIX);

const XSD = 'http://www.w3.org/2001/XMLSchema#';
/** The datatypes whose values are texts. */
const TEXT_DATATYPES: readonly string[] = [`${XSD}string`, `${XSD}anyURI`];
/** What separates the values of a list in the data source, and the ones a message gives. */
const LIST_SEPARATOR = '|';
/** The ways a message can give several values: a comma, or the separator of the data source. */
const GIVEN_SEPARATOR = /[,|]/;

/** The identifiers of the messages of the ontology that tell why a message cannot be taken as the change of a field. */
const WHY = 'presentation.assistant.field.';

/** A message that cannot be taken as the change of a field: the message of the ontology to say, and what fills it. */
export class FieldMessageError extends Error {
  readonly identifier: string;
  readonly parameters: Record<string, string>;

  constructor(kind: string, parameters: Record<string, string> = {}) {
    super(`${WHY}${kind}`);
    this.identifier = `${WHY}${kind}`;
    this.parameters = parameters;
  }
}

export type FieldMessage = { field: EntityField; value: string };

/** One character as it is compared: with no accent and no case. */
const plain = (character: string): string => character.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Where, in the text, the name ends when the text starts with it, as compared with no accent, no case and any run of
 * blanks as one; none when it does not, or when something other than a blank follows the name.
 */
function nameEnd(text: string, name: string): number | null {
  const wanted = [...name].map(plain).join('').replace(/\s+/g, ' ');
  let at = 0;
  let matched = '';
  while (at < text.length && matched.length < wanted.length) {
    const character = text[at];
    if (/\s/.test(character)) {
      while (at < text.length && /\s/.test(text[at])) at += 1;
      matched += ' ';
    } else {
      matched += plain(character);
      at += 1;
    }
    if (!wanted.startsWith(matched)) return null;
  }
  if (matched !== wanted) return null;
  return at === text.length || /\s/.test(text[at]) ? at : null;
}

/** The name of the field the person reads: in the language of the screen, else the identifier. */
export const fieldName = (field: EntityField): string => nameIn(field.labels, getLocale()) ?? field.name;

/** Why the field cannot be written by a message, as the id of the message of the ontology that tells it; none when it can. */
function reasonUnsupported(field: EntityField, declared: FacadeField | undefined): string | null {
  if (!field.editable) return 'not_editable';
  if (field.referencesEntities) return 'references_entities';
  if (field.geometries) return 'geometry';
  if (declared?.resource_facade) return 'alternative_visualization';
  const datatype = declared?.datatype ?? field.datatype;
  if (declared?.multivalued) return datatype === undefined || TEXT_DATATYPES.includes(datatype) ? null : 'not_text_datatype';
  if (declared?.alternative_visualization) return 'alternative_visualization';
  return datatype === undefined || TEXT_DATATYPES.includes(datatype) || isWritableDatatype(datatype) ? null : 'not_text_datatype';
}

const sameItem = (left: string, right: string): boolean => [...left].map(plain).join('') === [...right].map(plain).join('');

/**
 * The list a message makes of the one the field has: `+a, b` adds the items it does not have yet, `-a, b` takes them out, and
 * the items alone are the whole list. The items are separated by a comma or by `|`.
 */
function listOfMessage(field: EntityField, name: string, text: string, options: string[] | undefined): string {
  const sign = text[0] === '+' || text[0] === '-' ? text[0] : '';
  const given = text.slice(sign.length).split(GIVEN_SEPARATOR).map((item) => item.trim()).filter(Boolean);
  if (given.length === 0) throw new FieldMessageError('value_missing', { field: name });

  const items = given.map((item) => {
    if (!options || options.length === 0) return item;
    const chosen = options.find((option) => sameItem(option, item));
    if (!chosen) throw new FieldMessageError('option_invalid', { field: name, options: options.join(', ') });
    return chosen;
  });
  const current = field.values;
  let next: string[];
  if (sign === '+') {
    next = [...current];
    for (const item of items) if (!next.some((kept) => sameItem(kept, item))) next.push(item);
  } else if (sign === '-') {
    for (const item of items) {
      if (!current.some((kept) => sameItem(kept, item))) throw new FieldMessageError('list_item_missing', { field: name, item });
    }
    next = current.filter((kept) => !items.some((item) => sameItem(kept, item)));
  } else {
    next = items.filter((item, at) => items.findIndex((other) => sameItem(other, item)) === at);
  }
  if (next.length === current.length && next.every((item, at) => item === current[at])) throw new FieldMessageError('unchanged', { field: name });
  return next.join(LIST_SEPARATOR);
}

/**
 * The field a message says, and the value it gives it: the text after the prefix starts with the name of a field of the
 * entity in any language of its facade (or its identifier), and what comes after the name is the value. The longest name
 * that fits wins, so a field named by two words is not taken for the one named by the first. A date, a number or a yes or no is
 * written as a person does and kept as the data source does; a list is changed by `+` to add and `-` to take out. `entity` is how
 * the messages name the entity, a mention of it.
 *
 * Raises:
 *   FieldMessageError: the name is no field of the entity, the field cannot be written with a text, the value is empty or it
 *     is not one of the values the field takes; it says which message of the ontology tells it.
 */
export function fieldOfMessage(text: string, entity: string, fields: EntityField[], facade: Facade | null): FieldMessage {
  const body = text.trim().slice(FIELD_PREFIX.length).replace(/^\s+/, '');
  let best: { field: EntityField; end: number } | null = null;
  for (const field of fields) {
    for (const name of [field.name, ...Object.values(field.labels)]) {
      const end = nameEnd(body, name);
      if (end !== null && (best === null || end > best.end)) best = { field, end };
    }
  }
  if (best === null) {
    const typed = body.split(/\s+/)[0] || FIELD_PREFIX;
    throw new FieldMessageError('unknown', { name: typed, entity, fields: fields.map(fieldName).join(', ') });
  }

  const { field } = best;
  const declared = facade?.fields.find((candidate) => candidate.identifier === field.name);
  const reason = reasonUnsupported(field, declared);
  if (reason) throw new FieldMessageError(reason, { field: fieldName(field) });

  const name = fieldName(field);
  const value = body.slice(best.end).trim();
  if (!value) throw new FieldMessageError('value_missing', { field: name });
  const options = declared?.options ?? field.options;
  if (declared?.multivalued) return { field, value: listOfMessage(field, name, value, options) };
  if (options && options.length > 0) {
    const chosen = options.find((option) => option === value) ?? options.find((option) => sameItem(option, value));
    if (!chosen) throw new FieldMessageError('option_invalid', { field: name, options: options.join(', ') });
    return { field, value: chosen };
  }
  const datatype = declared?.datatype ?? field.datatype;
  if (datatype !== undefined && isWritableDatatype(datatype)) {
    const written = valueOfText(datatype, value);
    if (written === null) throw new FieldMessageError('value_invalid', { field: name, example: exampleOf(datatype) });
    return { field, value: written };
  }
  return { field, value };
}
