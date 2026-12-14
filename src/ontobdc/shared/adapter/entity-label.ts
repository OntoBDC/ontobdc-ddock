import type { Facade } from '@/ontobdc/shared/adapter/facade-labels';
import { nameIn } from '@/ontobdc/shared/adapter/facade-labels';
import { maskFor } from '@/ontobdc/shared/adapter/mask_by_datatype';
import type { EntityItem } from '@/ontobdc/shared/domain/model/entity';

/** The fields the container names an entity by, first the one it takes before: the name of an entity is the value of the first of them it has. */
const NAME_FIELDS = ['title', 'name', 'date'];

/**
 * The name of an entity as the person reads it: the name its data source gives, written the way the field it is the value of is
 * written, with the mask the facade gives that field in the language (a day is "16 de janeiro de 2026 (UTC)", not "2026-01-16").
 * A name that is the value of no field the facade knows, or of one with no mask for the language, is the name as it is, and so is
 * every name while the facade of the type is not known. Only what is shown changes: the name stays the key the entities are sorted
 * and found by.
 */
export function entityLabel(item: EntityItem, facade: Facade | null, locale: string): string {
  if (!item.name) return item.id;
  const field = NAME_FIELDS.map((name) => item.fields.find((candidate) => candidate.name === name && candidate.values.length > 0)).find((candidate) => candidate !== undefined);
  if (!field || field.values[0] !== item.name) return item.name;
  const declared = facade?.fields.find((candidate) => candidate.identifier === field.name);
  const mask = nameIn(declared?.formats, locale);
  const apply = maskFor(declared?.datatype);
  return mask && apply ? apply(item.name, mask) : item.name;
}
