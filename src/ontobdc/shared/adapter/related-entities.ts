import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import type { RelatedEntityPresenter } from '@/ontobdc/shared/domain/model/related-entity';

/** Separates the values that a list field holds. */
const SEPARATOR = '|';

/** The presenters of the addons, each one the `presenter` of a file of `plugin/related` of the addon. */
const modules = import.meta.glob<{ presenter: RelatedEntityPresenter }>('@/addon/*/ddock/plugin/related/*.ts', { eager: true });

/** The presenter an addon offers for the entities of the type, an IRI; none when they are shown as their facade says. */
export function relatedPresenterOf(entityType: string): RelatedEntityPresenter | undefined {
  return Object.values(modules).map((module) => module.presenter).find((presenter) => presenter.entityType === entityType);
}

/** The global ids of the entities the entity says it is related to, in any of its fields that point to entities. */
const statedBy = (item: EntityItem): string[] =>
  item.fields
    .filter((field) => field.referencesEntities === true)
    .flatMap((field) => field.values.flatMap((value) => value.split(SEPARATOR)))
    .map((id) => id.trim());

/**
 * The IRI of the type of the entity: the one, among the types its dataset declares, that the entity names by its local
 * name. Two ontologies may have types with the same local name (`Appointment`), so the name alone does not tell the type.
 */
function typeOf(group: EntityGroup, item: EntityItem): string {
  const type = group.entityTypes.find((iri) => iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1) === item.type);
  if (!type) throw new Error(`The entity ${item.id} is of the type "${item.type}", which its dataset ${group.id} does not declare.`);
  return type;
}

/**
 * The entities related to the entity, among the entities read, by the IRI of their type. A relation
 * (`obdc:relatedEntity`, and the fields that specialize it) relates the two entities, whichever of them states it.
 */
export function relatedEntitiesByType(id: string): Map<string, EntityItem[]> {
  const repository = EntityRepository.getInstance();
  const entity = repository.find(id)?.item;
  const stated = new Set(entity ? statedBy(entity) : []);
  const byType = new Map<string, EntityItem[]>();
  for (const group of repository.all()) {
    for (const item of group.items) {
      if (item.id === id || !(stated.has(item.id) || statedBy(item).includes(id))) continue;
      const type = typeOf(group, item);
      byType.set(type, [...(byType.get(type) ?? []), item]);
    }
  }
  return byType;
}
