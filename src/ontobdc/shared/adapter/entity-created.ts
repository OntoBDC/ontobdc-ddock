import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { CONTAINER_ENTITY_COMMAND } from '@/ontobdc/shared/domain/model/container-command';

/** The tab that is opened once an entity is created: the one of the entity, or the one it was made to be chosen in. */
export type CreatedTab = { id: string; component: string; title: string };

/**
 * What follows the creation of an entity, wherever it was asked for (the form of a new entity, a command written to the
 * assistant): it is told that the entity was created in its group, the database waits for it, the tab is opened, and the
 * entities are read again so the database and the tab have it.
 */
export function afterEntityCreated(source: string, group: string, id: string, tab: CreatedTab): void {
  eventBus.publish('presentation.entity.created', source, { group, id });
  EntityRepository.getInstance().expect(id);
  eventBus.publish('presentation.main.panel.open.requested', source, { container: 'surface', ...tab });
  eventBus.publish('presentation.main.command.requested', source, { requestId: crypto.randomUUID(), command: CONTAINER_ENTITY_COMMAND });
}
