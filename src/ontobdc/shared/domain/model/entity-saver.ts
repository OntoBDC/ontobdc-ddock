import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';

/**
 * What an addon gives to save the entities of a kind its own way, in `plugin/save/<name>.ts` (as `saver`): the
 * container saves the others with `ontobdc container --entity <id> --update`.
 */
export type EntitySaver = {
  /** Whether the saver saves this entity, of this group (the dataset that keeps it). */
  handles(group: EntityGroup, item: EntityItem): boolean;
  /** Saves the changes, by the key of the field (`fieldKey`); it throws when they could not be saved. */
  save(id: string, changes: Record<string, string>, source: string): Promise<void>;
  /** Reads the entity again, so its tab shows what was saved. */
  refresh(id: string, source: string): Promise<void>;
};
