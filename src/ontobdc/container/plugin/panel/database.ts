import { onOpenGesture } from '@/ontobdc/shared/adapter/viewport';
import { createActionMenu, runAction, type ActionMenuTable } from '@/ontobdc/shared/adapter/action-menu';
import { entityLabel } from '@/ontobdc/shared/adapter/entity-label';
import { withEntitiesRead } from '@/ontobdc/shared/adapter/entity-groups';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { NEW_ICON, OPEN_ICON, REFRESH_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { listSkeleton, watchCommand } from '@/ontobdc/shared/adapter/command-pending';
import { CONTAINER_ENTITY_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import { applyTranslations, getLocale, onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'database';

/** The actions of an entity, in the order its ⋯ menu shows them. */
const ITEM_MENU: ActionMenuTable = [
  { id: 'open', label: 'database.menu.open', icon: OPEN_ICON, event: 'presentation.database.item.opened' },
];

/** The actions of a group, in the order its ⋯ menu shows them. */
const GROUP_MENU: ActionMenuTable = [
  { id: 'open', label: 'database.menu.open', icon: OPEN_ICON, event: 'presentation.database.group.open.requested' },
  { id: 'new', label: 'database.menu.new', icon: NEW_ICON, event: 'presentation.entity.new.requested' },
  { id: 'refresh', label: 'explorer.menu.refresh', icon: REFRESH_ICON, event: 'presentation.container.refresh.requested' },
];

/**
 * The database panel. Its groups are the datasets of the container's container,
 * as `ontobdc container --entity` answers them, and arrive in
 * `presentation.container.entities.found`, which replaces them all. Each group is
 * an accordion section and only one is open at a time; opening one shows its entities
 * and publishes `presentation.database.group.activated`, and the Open of its ⋯ menu publishes
 * `presentation.database.group.open.requested`, which opens its table. Under a group, each entity shows its
 * name; a double click or the menu's Open publishes
 * `presentation.database.item.opened`. The panel starts disabled and is enabled
 * when a container opens. It only shows and reports; what those events mean is up
 * to the listeners.
 */
export default function makeDatabase(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content tree-panel database-panel';

  let activated = false;
  const setInactive = (inactive: boolean): void => {
    root.classList.toggle('inactive', inactive);
    root.setAttribute('aria-disabled', inactive ? 'true' : 'false');
    root.inert = inactive;
  };
  const activate = (): void => {
    if (activated) return;
    activated = true;
    setInactive(false);
  };
  setInactive(true);

  let groups: EntityGroup[] = [];
  let openGroup: string | null = null;
  /** The alphabetical order each group is sorted in, by group id; a group not in it keeps the order the CLI gave. */
  const sortOrder = new Map<string, 'asc' | 'desc'>();
  let failure: string | null = null;
  /** Whether `ontobdc container --entity` is running: the list shows a skeleton, or fades while it is read again. */
  let pending = false;
  const moreMenu = createActionMenu(SOURCE);
  let selected: HTMLLIElement | null = null;

  const emptyMessage = (): HTMLParagraphElement => {
    const empty = document.createElement('p');
    empty.className = 'tree-empty';
    empty.dataset.i18n = 'database.empty';
    empty.textContent = translate('database.empty');
    return empty;
  };

  const select = (item: HTMLLIElement): void => {
    selected?.classList.remove('selected');
    selected = item;
    item.classList.add('selected');
  };

  /** The name of an entity as the list shows it: written the way its field is, once the facade of its type is known. */
  const labelOf = (entity: EntityItem): string => entityLabel(entity, EntityRepository.getInstance().facadeOfEntityType(entity.type), getLocale());

  const renderEntity = (group: EntityGroup, entity: EntityItem): HTMLLIElement => {
    const item = document.createElement('li');
    item.className = 'tree-node file entity';
    item.dataset.id = entity.id;
    item.setAttribute('role', 'treeitem');
    const row = document.createElement('div');
    row.className = 'tree-row';
    row.style.setProperty('--depth', '0');
    const label = labelOf(entity);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tree-item';
    button.textContent = label;
    button.title = [entity.type, entity.id].filter(Boolean).join(' — ');

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'tree-more';
    more.dataset.item = entity.id;
    more.setAttribute('aria-label', translate('database.moreActions', { item: label }));
    more.textContent = '⋯';

    const openPayload = { group: group.id, id: entity.id };
    button.addEventListener('click', () => {
      select(item);
      moreMenu.close();
    });
    onOpenGesture(button, () => {
      select(item);
      runAction(SOURCE, ITEM_MENU, 'open', openPayload);
    });
    more.addEventListener('click', (event) => {
      event.stopPropagation();
      select(item);
      if (moreMenu.isOpen()) { moreMenu.close(); return; }
      moreMenu.show(more, ITEM_MENU, openPayload);
    });
    row.append(button, more);
    item.appendChild(row);
    return item;
  };

  const sortedItems = (group: EntityGroup): EntityItem[] => {
    const order = sortOrder.get(group.id);
    if (!order) return group.items;
    const sign = order === 'asc' ? 1 : -1;
    const nameOf = (entity: EntityItem): string => entity.name || entity.id;
    return [...group.items].sort((a, b) => sign * nameOf(a).localeCompare(nameOf(b), getLocale(), { numeric: true, sensitivity: 'base' }));
  };

  const render = (): void => {
    moreMenu.close();
    selected = null;
    const sections: HTMLElement[] = [];
    if (failure !== null) {
      const error = document.createElement('p');
      error.className = 'tree-empty database-failure';
      error.dataset.i18n = 'database.failed';
      error.textContent = translate('database.failed');
      error.title = failure;
      sections.push(error);
    }
    root.dataset.loading = String(pending);
    if (groups.length === 0 && failure === null) sections.push(pending ? listSkeleton() : emptyMessage());
    if (openGroup === null || !groups.some((group) => group.id === openGroup)) openGroup = groups[0]?.id ?? null;

    for (const group of groups) {
      const section = document.createElement('details');
      section.open = group.id === openGroup;
      section.dataset.group = group.id;
      const summary = document.createElement('summary');
      const label = document.createElement('span');
      label.className = 'tree-group-label';
      label.textContent = group.title.toLocaleUpperCase();
      summary.appendChild(label);

      // Sorts the group's entities by name: A to Z, then Z to A, and so on.
      const order = sortOrder.get(group.id);
      const sort = document.createElement('button');
      sort.type = 'button';
      sort.className = 'group-sort';
      sort.dataset.group = group.id;
      sort.dataset.order = order ?? 'none';
      sort.hidden = group.id !== openGroup;
      sort.textContent = order === 'asc' ? 'A→Z' : order === 'desc' ? 'Z→A' : 'A↕Z';
      sort.title = translate(order === 'asc' ? 'group.sort.desc' : 'group.sort.asc');
      sort.setAttribute('aria-label', sort.title);
      sort.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        sortOrder.set(group.id, order === 'asc' ? 'desc' : 'asc');
        render();
      });
      summary.appendChild(sort);

      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'tree-group-more';
      more.dataset.group = group.id;
      more.hidden = group.id !== openGroup;
      more.setAttribute('aria-label', translate('database.group.actions', { group: group.title }));
      more.addEventListener('click', (event) => {
        event.stopPropagation();
        if (moreMenu.isOpen()) { moreMenu.close(); return; }
        moreMenu.show(more, GROUP_MENU, { group: group.id });
      });
      summary.appendChild(more);

      summary.addEventListener('click', (event) => {
        event.preventDefault();
        if (section.open) return;
        for (const sibling of root.querySelectorAll<HTMLDetailsElement>(':scope > details')) sibling.open = false;
        section.open = true;
        openGroup = group.id;
        // Opening the section only shows the entities of the group: its table is opened from its ⋯ menu.
        eventBus.publish('presentation.database.group.activated', SOURCE, { group: group.id });
      });
      section.appendChild(summary);

      const body = document.createElement('div');
      body.className = 'tree-group-body database-group-body';
      if (group.items.length === 0) {
        body.appendChild(pending ? listSkeleton() : emptyMessage());
      } else {
        const list = document.createElement('ul');
        list.className = 'tree database-list';
        list.setAttribute('role', 'tree');
        list.append(...sortedItems(group).map((entity) => renderEntity(group, entity)));
        body.appendChild(list);
      }
      section.appendChild(body);
      sections.push(section);
    }
    root.replaceChildren(...sections);
    applyTranslations(root);
    askFacades();
  };

  /**
   * The names of the entities of the open group are written the way their fields are, which the facade of their type says: it is
   * asked for once a type, when the group shows, and the names are written again when it arrives.
   */
  const askedFacades = new Set<string>();
  const askFacades = (): void => {
    const repository = EntityRepository.getInstance();
    const open = groups.find((group) => group.id === openGroup);
    for (const type of new Set((open?.items ?? []).map((item) => item.type))) {
      if (!type || askedFacades.has(type) || repository.facadeOfEntityType(type) || repository.hasNoFacadeForEntityType(type)) continue;
      askedFacades.add(type);
      eventBus.publish('presentation.entity.facade.requested', SOURCE, { entityType: type });
    }
  };

  /** Writes the names again where they are: the row that is selected and the menu that is open stay as they were. */
  const relabel = (): void => {
    const entities = new Map(groups.flatMap((group) => group.items).map((entity) => [entity.id, entity]));
    for (const item of root.querySelectorAll<HTMLLIElement>('li.entity')) {
      const entity = entities.get(item.dataset.id ?? '');
      if (!entity) continue;
      const label = labelOf(entity);
      const button = item.querySelector<HTMLButtonElement>('.tree-item');
      const more = item.querySelector<HTMLButtonElement>('.tree-more');
      if (!button || !more) throw new Error(`The row of the entity ${entity.id} has no name or menu button.`);
      button.textContent = label;
      more.setAttribute('aria-label', translate('database.moreActions', { item: label }));
    }
  };

  render();

  const unsubscribers = [
    watchCommand((command) => command === CONTAINER_ENTITY_COMMAND, (value) => { pending = value; render(); }),
    eventBus.subscribe('presentation.container.local.opened', activate),
    eventBus.subscribe('presentation.container.remote.opened', activate),
    eventBus.subscribe('presentation.container.state.reported', ({ payload }) => {
      if (payload?.container) activate();
    }),
    // Only the active group offers its actions: its ⋯ and its sort button are shown, every other one is hidden.
    eventBus.subscribe('presentation.database.group.activated', ({ payload }) => {
      if (!payload?.group) return;
      openGroup = payload.group;
      askFacades();
      moreMenu.close();
      for (const more of root.querySelectorAll<HTMLButtonElement>('.tree-group-more')) more.hidden = more.dataset.group !== payload.group;
      for (const sort of root.querySelectorAll<HTMLButtonElement>('.group-sort')) sort.hidden = sort.dataset.group !== payload.group;
    }),
    eventBus.subscribe('presentation.container.entities.found', ({ payload }) => {
      groups = Array.isArray(payload?.groups) ? payload.groups : [];
      failure = null;
      render();
    }),
    // One entity was read again: it takes the place of the one the group had.
    eventBus.subscribe('presentation.container.entity.found', ({ payload }) => {
      groups = withEntitiesRead(groups, Array.isArray(payload?.groups) ? payload.groups : []);
      render();
    }),
    eventBus.subscribe('presentation.container.entities.failed', ({ payload }) => {
      failure = payload?.message ?? '';
      render();
    }),
    // The facade of a type arrived: the names of its entities are written again.
    eventBus.subscribe('presentation.entity.facade.found', relabel),
    onLocaleChange(render),
  ];

  // A container may already be open by the time the panel mounts; ask for the
  // current state so the panel does not stay locked forever.
  eventBus.publish('presentation.container.state.requested', SOURCE);

  return {
    element: root,
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      moreMenu.close();
      root.remove();
    },
  };
}
