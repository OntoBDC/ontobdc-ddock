import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { fieldKey } from '@/ontobdc/shared/adapter/entity-field-key';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { createMoreMenu } from '@/ontobdc/shared/adapter/more-menu';
import { nameIn } from '@/ontobdc/shared/adapter/facade-labels';
import { applyTranslations, getLocale, onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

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

  /** A column the person added from the properties the group offers: the elements may hold no value of it yet, and it lasts while the tab is open. */
  type ExtraColumn = { key: string; name: string; labels: Record<string, string>; group: string; groupLabels: Record<string, string> };
  const extraColumns: ExtraColumn[] = [];
  const menu = createMoreMenu();
  let columnsAnchor: HTMLElement | null = null;

  /** What heads a column of a property set: the set and the property, each by its name in the language. */
  const propertyTitle = (column: { name: string; labels: Record<string, string>; group: string; groupLabels: Record<string, string> }): string =>
    `${nameIn(column.groupLabels, getLocale()) ?? column.group} › ${nameIn(column.labels, getLocale()) ?? column.name}`;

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
    // A property of a set is told from a field of another by its set: the key of a column is the one a save carries.
    const described = new Map<string, ExtraColumn>();
    for (const field of group.items.flatMap((item) => item.fields)) {
      if (field.group) described.set(fieldKey(field), { key: fieldKey(field), name: field.name, labels: field.labels, group: field.group, groupLabels: field.groupLabels ?? {} });
    }
    for (const extra of extraColumns) if (!described.has(extra.key)) described.set(extra.key, extra);
    const columns = [...new Set([...group.items.flatMap((item) => item.fields.map((field) => fieldKey(field))), ...extraColumns.map((extra) => extra.key)])];

    const table = document.createElement('table');
    table.className = 'entity-table';
    const head = table.createTHead().insertRow();
    for (const name of columns) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      const grouped = described.get(name);
      // The facade names the columns of its own fields; the ones of a property set are named here, as the facade does not know them.
      const title = grouped ? propertyTitle(grouped) : name;
      cell.textContent = title;
      cell.title = title;
      cell.dataset.field = name;
      head.append(cell);
    }
    if (group.addableColumns) {
      const more = document.createElement('th');
      more.scope = 'col';
      more.className = 'table-add-column';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'table-add';
      button.textContent = '+';
      button.title = translate('table.columns.add');
      button.setAttribute('aria-label', translate('table.columns.add'));
      button.addEventListener('click', () => {
        columnsAnchor = button;
        eventBus.publish('presentation.table.columns.requested', SOURCE, { group: groupId });
      });
      more.append(button);
      head.append(more);
    }
    const body = table.createTBody();
    for (const item of group.items) {
      const row = body.insertRow();
      row.dataset.id = item.id;
      row.dataset.name = item.name;
      for (const name of columns) {
        const cell = row.insertCell();
        const field = item.fields.find((candidate) => fieldKey(candidate) === name);
        const values = field?.values ?? [];
        cell.dataset.field = name;
        // A field the entity says is editable, and that holds at most one value, is changed in place: the save is the one of the tab of the entity.
        // A column added from the properties of the group is editable where the entity has no value of it yet.
        if ((field?.editable ?? described.has(name)) && values.length <= 1) {
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'cell-input';
          input.value = values[0] ?? '';
          input.addEventListener('change', () => {
            eventBus.publish('presentation.entity.save.requested', SOURCE, { id: item.id, changes: { [name]: input.value } });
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
      cell.colSpan = columns.length + (group.addableColumns ? 1 : 0);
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
    eventBus.subscribe('presentation.table.columns.found', ({ payload }) => {
      if (!payload || payload.group !== groupId || !columnsAnchor) return;
      const actions = payload.sets.map((set) => ({
        id: `set:${set.name}`,
        label: nameIn(set.labels, getLocale()) ?? set.name,
        run: () => undefined,
        children: set.properties.map((property) => ({
          id: `${set.name}.${property.name}`,
          label: nameIn(property.labels, getLocale()) ?? property.name,
          run: () => {
            if (!extraColumns.some((extra) => extra.key === `${set.name}.${property.name}`)) {
              extraColumns.push({ key: `${set.name}.${property.name}`, name: property.name, labels: property.labels, group: set.name, groupLabels: set.labels });
            }
            render();
          },
        })),
      }));
      menu.show(columnsAnchor, actions);
    }),
    onLocaleChange(render),
  ];

  return {
    element: root,
    mounted: () => {
      eventBus.publish('presentation.main.panel.table.opened', SOURCE, { group: groupId, panelId: root.id });
    },
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      menu.close();
      watching.disconnect();
      root.remove();
    },
  };
}
