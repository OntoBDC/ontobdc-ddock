import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { fieldKey } from '@/ontobdc/shared/adapter/entity-field-key';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { applyTranslations, onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'table';
const ID_PREFIX = 'table:';
const VALUES_SEPARATOR = '|';

/**
 * A Surface tab with a whole group of the database as a table: a row per
 * entity, a column per field the data holds. It draws the values as the data
 * source holds them, each cell and column addressable by the identifier of its
 * field (`data-field`); the facade setup of the group (a state machine that
 * `presentation.main.panel.table.opened` starts) then orders and names the
 * columns and shows the values by their datatype. The Dockview panel id is
 * `table:<group>`, where group is the dataset's path in the container. It draws
 * again when the entities are read again or the language changes.
 */
export default function makeTable({ id }: { id: string }): Mountable {
  const groupId = id.startsWith(ID_PREFIX) ? id.slice(ID_PREFIX.length) : id;
  const repository = EntityRepository.getInstance();

  const root = document.createElement('div');
  root.id = `table-panel:${encodeURIComponent(groupId)}`;
  root.className = 'panel-content table-viewer';
  root.tabIndex = -1;

  /** The `+` that asks for a new entity of the group; what makes it is up to whoever listens. */
  const addButton = (): HTMLButtonElement => {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'table-add';
    add.textContent = '+';
    add.title = translate('table.add');
    add.setAttribute('aria-label', translate('table.add'));
    add.addEventListener('click', () => eventBus.publish('presentation.table.row.add.requested', SOURCE, { group: groupId }));
    return add;
  };

  const render = (): void => {
    const group = repository.findGroup(groupId);
    if (!group || group.items.length === 0) {
      root.dataset.state = 'empty';
      const empty = document.createElement('p');
      empty.className = 'tree-empty';
      empty.dataset.i18n = 'database.empty';
      empty.textContent = translate('database.empty');
      // A group that takes new entities keeps its `+` with none in it: it is how the first one is made.
      root.replaceChildren(...(group?.addable ? [empty, addButton()] : [empty]));
      return;
    }

    // Until its setup is over (the facade says what the columns are, and what of them is in a card on a phone) the tab is reading what it shows:
    // the framework darkens the screen of a phone with a spinner for as long as the state is `loading`.
    root.dataset.state = root.dataset.setup === 'done' ? 'ready' : 'loading';
    // Every field any entity of the group holds is a column, the ones of the first entity first; the facade then puts its own to the left.
    const columns = [...new Set(group.items.flatMap((item) => item.fields.map((field) => field.name)))];

    const table = document.createElement('table');
    table.className = 'entity-table';
    const head = table.createTHead().insertRow();
    for (const name of columns) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = name;
      cell.title = name;
      cell.dataset.field = name;
      head.append(cell);
    }
    const body = table.createTBody();
    for (const item of group.items) {
      const row = body.insertRow();
      row.dataset.id = item.id;
      row.dataset.name = item.name;
      for (const name of columns) {
        const cell = row.insertCell();
        const field = item.fields.find((candidate) => candidate.name === name);
        const values = field?.values ?? [];
        cell.dataset.field = name;
        // A field the entity says is editable, and that holds at most one value, is changed in place: the save is the one of the tab of the entity.
        if (field?.editable && values.length <= 1) {
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'cell-input';
          input.value = values[0] ?? '';
          input.addEventListener('change', () => {
            eventBus.publish('presentation.entity.save.requested', SOURCE, { id: item.id, changes: { [fieldKey(field)]: input.value } });
          });
          cell.append(input);
        } else if (values.length === 0) {
          cell.className = 'entity-empty';
          cell.textContent = '-';
        } else {
          const box = document.createElement('div');
          box.className = 'cell';
          box.textContent = values.join(VALUES_SEPARATOR);
          cell.append(box);
        }
      }
    }
    if (group.addable) {
      const foot = table.createTFoot().insertRow();
      const cell = foot.insertCell();
      cell.colSpan = columns.length;
      cell.append(addButton());
    }
    root.replaceChildren(table);
    applyTranslations(root);
  };

  /**
   * What a phone draws in place of the table: a card for each row, each value under the name of its column, which is what the
   * columns are called once the facade has named them, so it is copied from the header every time the table changes. What of a row is
   * in its card is the facade's to say (`data-listing` of the cell); a row with no title is headed by the name of the entity.
   * Nothing is changed on the screen of a desktop: the cards are the CSS of the mobile layout.
   */
  const labelCells = (): void => {
    for (const table of root.querySelectorAll<HTMLTableElement>('table.entity-table')) {
      const names = new Map([...table.querySelectorAll<HTMLElement>('thead th[data-field]')].map((column) => [column.dataset.field ?? '', column.textContent ?? '']));
      for (const cell of table.querySelectorAll<HTMLElement>('tbody td[data-field]')) {
        const field = cell.dataset.field ?? '';
        cell.dataset.label = names.get(field) ?? field;
      }
    }
  };
  const watching = new MutationObserver(labelCells);
  watching.observe(root, { subtree: true, childList: true, characterData: true });

  render();

  const unsubscribers = [
    eventBus.subscribe('presentation.container.entities.found', render),
    eventBus.subscribe('presentation.container.entity.found', render),
    onLocaleChange(render),
  ];

  return {
    element: root,
    mounted: () => {
      eventBus.publish('presentation.main.panel.table.opened', SOURCE, { group: groupId, panelId: root.id });
    },
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      watching.disconnect();
      root.remove();
    },
  };
}
