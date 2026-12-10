import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'entity_link';

/** The name of the field of an entity that holds what it is, in a few words. */
const DESCRIPTION_FIELD = 'description';

/**
 * The link to an entity of the container: it shows the title of the entity and, when it is clicked, asks for the
 * entity to be opened in a tab of the application, as a double click on it in a panel does. Over it, the tooltip
 * is the description of the entity, or says there is none. An id that is not among the entities the repository
 * keeps has no link: it is not known yet, or not any more.
 */
export function entityLink(id: string): HTMLAnchorElement | undefined {
  const found = EntityRepository.getInstance().find(id);
  if (!found) return undefined;

  const description = found.item.fields.find((field) => field.name === DESCRIPTION_FIELD)?.values[0]?.trim();
  const link = document.createElement('a');
  link.className = 'entity-reference-link';
  link.href = '#';
  link.textContent = found.item.name || id;
  link.title = description || translate('entity.reference.noDescription');
  link.addEventListener('click', (event) => {
    event.preventDefault();
    eventBus.publish('presentation.database.item.opened', SOURCE, { group: found.group.id, id });
  });
  return link;
}
