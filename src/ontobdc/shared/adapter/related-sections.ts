import { entityLink } from '@/ontobdc/shared/adapter/entity-link';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { nameIn, type Facade } from '@/ontobdc/shared/adapter/facade-labels';
import { maskFor } from '@/ontobdc/shared/adapter/mask_by_datatype';
import { relatedEntitiesByType, relatedPresenterOf } from '@/ontobdc/shared/adapter/related-entities';
import type { EntityItem } from '@/ontobdc/shared/domain/model/entity';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'related_sections';

export type RelatedSections = {
  element: HTMLElement;
  /** Draws the blocks again, from the entities and the facades known now. */
  draw(): void;
  dispose(): void;
};

/** What the facade of the type puts in a listing of its entities besides the title, for one of them; empty until the facade is known. */
function summaryOf(item: EntityItem, facade: Facade | null): HTMLElement {
  const list = document.createElement('dl');
  list.className = 'entity-fields';
  for (const declared of facade?.fields.filter((field) => field.listing === 'summary') ?? []) {
    const values = item.fields.find((field) => field.name === declared.identifier)?.values ?? [];
    if (values.length === 0) continue;
    const mask = nameIn(declared.formats, getLocale());
    const apply = maskFor(declared.datatype);
    const term = document.createElement('dt');
    term.textContent = nameIn(declared.labels, getLocale()) ?? declared.identifier;
    const detail = document.createElement('dd');
    detail.textContent = values.map((value) => (mask && apply ? apply(value, mask) : value)).join(', ');
    list.append(term, detail);
  }
  return list;
}

/**
 * The entities related to an entity, at the end of the fields of its tab: a block that opens and closes for each type of
 * entity, named by the facade of the type, with how many there are. Under the title of each one, which opens it, is what
 * the addon of the type shows of it, or what its facade puts in a listing. The blocks are closed until the person opens
 * them, stay as they were left when the tab is drawn again, and only draw what they hold while they are open.
 */
export function relatedSections(id: string): RelatedSections {
  const element = document.createElement('div');
  element.className = 'entity-related';
  /** The types whose block is open, and the ones whose facade was asked for. */
  const opened = new Set<string>();
  const asked = new Set<string>();
  /** What frees what each open block holds, by type. */
  const disposers = new Map<string, Array<() => void>>();

  const clear = (type: string): void => {
    disposers.get(type)?.forEach((dispose) => dispose());
    disposers.delete(type);
  };

  const card = (type: string, item: EntityItem, facade: Facade | null): HTMLElement => {
    const article = document.createElement('article');
    article.className = 'entity-related-item';
    const title = document.createElement('div');
    title.className = 'entity-related-title';
    title.append(entityLink(item.id) ?? item.id);
    const presenter = relatedPresenterOf(type);
    if (!presenter) {
      article.append(title, summaryOf(item, facade));
      return article;
    }
    const shown = presenter.present(item);
    disposers.set(type, [...(disposers.get(type) ?? []), shown.dispose]);
    article.append(title, shown.element);
    return article;
  };

  const draw = (): void => {
    [...disposers.keys()].forEach(clear);
    const repository = EntityRepository.getInstance();
    const locale = getLocale();
    const blocks = [...relatedEntitiesByType(id)].map(([type, items]) => {
      const facade = repository.facadeOfEntityType(type);
      if (!facade && !asked.has(type) && !repository.hasNoFacadeForEntityType(type)) {
        asked.add(type);
        eventBus.publish('presentation.entity.facade.requested', SOURCE, { entityType: type });
      }
      const name = nameIn(facade?.labels, locale) ?? items[0].type;
      const block = document.createElement('details');
      block.className = 'entity-group';
      block.dataset.entityType = type;
      const heading = document.createElement('summary');
      heading.className = 'entity-group-title';
      heading.textContent = `${name} (${items.length})`;
      const body = document.createElement('div');
      const fill = (): void => {
        clear(type);
        body.replaceChildren(...(opened.has(type) ? items.map((item) => card(type, item, facade)) : []));
      };
      block.open = opened.has(type);
      fill();
      block.addEventListener('toggle', () => {
        // A block that was drawn open tells it too, and one that was replaced says nothing of the one in its place.
        if (block.parentElement !== element || block.open === opened.has(type)) return;
        if (block.open) opened.add(type);
        else opened.delete(type);
        fill();
      });
      block.append(heading, body);
      return { name, block };
    });
    blocks.sort((left, right) => left.name.localeCompare(right.name, locale));
    element.replaceChildren(...blocks.map(({ block }) => block));
  };

  // The name of a type and what is shown of its entities come with its facade.
  const unsubscribe = eventBus.subscribe('presentation.entity.facade.found', ({ payload }) => {
    if (payload && asked.has(payload.entityType)) draw();
  });

  return {
    element,
    draw,
    dispose: () => {
      unsubscribe();
      [...disposers.keys()].forEach(clear);
    },
  };
}
