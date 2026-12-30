import type { EntityItem } from '@/ontobdc/shared/domain/model/entity';

/**
 * What an addon gives to show the entities of a type its own way where they are listed as related to another one, in
 * `plugin/related/<name>.ts` (as `presenter`): the others show what the facade of their type puts in a listing.
 */
export type RelatedEntityPresenter = {
  /** The entity type it shows, an IRI. */
  entityType: string;
  /** Draws what goes under the title of the entity, which is not its own to draw; `dispose` frees what that holds. */
  present(item: EntityItem): { element: HTMLElement; dispose(): void };
};
