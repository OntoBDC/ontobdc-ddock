import { listSkeleton } from '@/ontobdc/shared/adapter/command-pending';
import { entityActions } from '@/ontobdc/shared/adapter/entity-actions';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { documentPath } from '@/ontobdc/shared/adapter/document-iri';
import { entityLabel } from '@/ontobdc/shared/adapter/entity-label';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { clearPending, markPending, nameIn } from '@/ontobdc/shared/adapter/facade-labels';
import { relatedSections } from '@/ontobdc/shared/adapter/related-sections';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { fieldKey } from '@/ontobdc/shared/adapter/entity-field-key';
import type { EntityField } from '@/ontobdc/shared/domain/model/entity';
import type { MessageKey } from '@/ontobdc/shared/plugin/i18n';
import { applyTranslations, getLocale, onLocaleChange, translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'entity';
const ID_PREFIX = 'entity:';

/**
 * The name of a field in the current language: the one the ontology gives in
 * the locale (`pt-br`), else in its language (`pt`), else English, else the
 * identifier the data source has.
 */
function fieldLabel(field: EntityField, locale: string): string {
  const tag = locale.toLowerCase();
  return field.labels[tag] ?? field.labels[tag.split('-')[0]] ?? field.labels.en ?? field.name;
}

const DATE = /^\d{4}-\d{2}-\d{2}([T\s]|$)/;
const IMAGE = /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i;

/**
 * The fields whose value the tab is likely to show differently once the facade is set up, judged by
 * the value: a date is masked, and the files that are images are drawn as a carousel. The facade
 * says it for sure, a little later; this is what the tab knows meanwhile.
 */
function likelyLazy(item: { fields: EntityField[] }): Map<string, 'text' | 'visual'> {
  const lazy = new Map<string, 'text' | 'visual'>();
  for (const field of item.fields) {
    const values = field.values.flatMap((value) => value.split('|')).map((value) => value.trim()).filter(Boolean);
    if (values.length === 0) continue;
    if (values.some((value) => IMAGE.test(documentPath(value) ?? ''))) lazy.set(field.name, 'visual');
    else if (values.every((value) => DATE.test(value))) lazy.set(field.name, 'text');
  }
  return lazy;
}

type Action = 'comment' | 'edit' | 'save' | 'discard' | 'delete' | 'refresh';

const ACTIONS: Array<{ action: Action; icon: string; label: MessageKey }> = [
  { action: 'comment', icon: '<path d="M2.5 3h11v7.5H8L5 13.5v-3H2.5z"/>', label: 'comment.button' },
  { action: 'edit', icon: '<path d="M10.5 2.5l3 3-7.5 7.5H3v-3z"/><path d="M9 4l3 3"/>', label: 'entity.action.edit' },
  { action: 'save', icon: '<path d="M3 2h8l2 2v9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"/><path d="M5 2v4h5V2M5 14v-4h6v4"/>', label: 'entity.action.save' },
  { action: 'discard', icon: '<path d="M3 6h6a3.5 3.5 0 0 1 0 7H6"/><path d="M5.5 3.5 3 6l2.5 2.5"/>', label: 'entity.action.discard' },
  { action: 'delete', icon: '<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4"/><path d="M6.5 6.5v5M9.5 6.5v5"/>', label: 'entity.action.delete' },
  { action: 'refresh', icon: '<path d="M13 8a5 5 0 1 1-1.5-3.5"/><path d="M13 2.5v3h-3"/>', label: 'entity.action.refresh' },
];

/**
 * A Surface tab with one entity of the database: its type, the dataset that
 * keeps it and every field its data source holds, whatever they are. The
 * fields are what `ontobdc container --entity` lists for the entity, so a new
 * kind of entity shows up here with nothing to change. The Dockview panel id is
 * `entity:<global id>`. The Comment, Edit, Save, Discard and Delete buttons are there
 * but disabled; the facade setup enables Comment when the facade says the entity can be commented on; Refresh is enabled, and publishes `presentation.entity.refresh.requested` with the id; the entity facade setup enables Edit when the facade declares an
 * editable field, and Edit then publishes `presentation.entity.edit.requested`
 * with the id; Delete is enabled the same way when the facade says its instances can
 * be deleted, and publishes `presentation.entity.delete.requested`. Nothing else
 * changes an entity yet. Closing the tab
 * publishes `presentation.main.entity.closed` with the id. After the fields come the
 * entities related to this one, by type (`relatedSections`).
 */
export default function makeEntity({ id }: { id: string }): Mountable {
  const globalId = id.startsWith(ID_PREFIX) ? id.slice(ID_PREFIX.length) : id;

  const root = document.createElement('div');
  root.id = `entity-panel:${encodeURIComponent(globalId)}`;
  root.className = 'panel-content entity-viewer';
  root.tabIndex = -1; // focusable, so a click in the tab activates it

  const actions = document.createElement('div');
  actions.className = 'entity-actions';
  const buttons = ACTIONS.map(({ action, icon, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `entity-action ${action}`;
    button.dataset.action = action;
    // Reading the entities again changes nothing in the tab, so it is there from the start.
    button.disabled = action !== 'refresh';
    button.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
    return { button, label };
  });
  // The buttons of the addons come before the ones of the core, and are on the bar of the entities their action applies to.
  const addonButtons = entityActions().map((action) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `entity-action ${action.id}`;
    button.dataset.action = action.id;
    button.hidden = true;
    button.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${action.icon}</svg>`;
    button.addEventListener('click', () => {
      eventBus.publish('presentation.entity.action.requested', SOURCE, { action: action.id, id: globalId });
    });
    return { action, button };
  });
  buttons.unshift(...addonButtons.map(({ action, button }) => ({ button, label: action.label })));
  actions.append(...buttons.map(({ button }) => button));
  actions.querySelector('button[data-action="refresh"]')?.addEventListener('click', () => {
    eventBus.publish('presentation.entity.refresh.requested', SOURCE, { id: globalId });
  });

  // The titles of the blocks of the fields that are open: the others are closed.
  const openGroups = new Set<string>();
  const related = relatedSections(globalId);

  const render = (): void => {
    for (const { button, label } of buttons) {
      button.title = translate(label);
      button.setAttribute('aria-label', translate(label));
    }

    // While the entity is being edited the fields are what the person is typing: drawing them again would lose it.
    // The skeletons the refresh put on its fields come off with the answer, which is not drawn.
    if (root.dataset.mode === 'editing') {
      clearPending(root);
      return;
    }

    const repository = EntityRepository.getInstance();
    const found = repository.find(globalId);
    actions.hidden = !found;
    for (const { action, button } of addonButtons) button.hidden = !found || !action.applies(found);
    // An entity the lists do not have yet is not missing: they are still being read.
    if (!found && (!repository.isLoaded() || repository.isExpected(globalId)) && !readFailed) {
      root.dataset.state = 'loading';
      root.replaceChildren(actions, listSkeleton(6));
      return;
    }
    root.dataset.state = found ? 'ready' : 'missing';
    if (!found) {
      const missing = document.createElement('p');
      missing.className = 'entity-missing';
      missing.dataset.i18n = 'entity.viewer.missing';
      missing.textContent = translate('entity.viewer.missing');
      root.replaceChildren(actions, missing);
      applyTranslations(root);
      return;
    }

    const { group, item } = found;
    const header = document.createElement('header');
    if (item.type) {
      const type = document.createElement('span');
      type.className = 'entity-type';
      type.textContent = item.type;
      header.append(type);
    }
    const title = document.createElement('h2');
    title.className = 'entity-title';
    title.textContent = entityLabel(item, repository.facadeOfEntityType(item.type), getLocale());
    const dataset = document.createElement('p');
    dataset.className = 'entity-dataset';
    dataset.textContent = translate('entity.viewer.dataset', { dataset: group.title });
    header.append(title, dataset);

    // A field of a group goes in the block of the group, under its title; the others are the block with no title.
    const drawFields = (list: EntityField[]): HTMLDListElement => {
      const fields = document.createElement('dl');
      fields.className = 'entity-fields';
      for (const field of list) {
        // What names the field in the tab: its name, and its group when it has one, as two groups may have a field of one name.
        const key = fieldKey(field);
        // Stable across locale changes and renders; unique across entity tabs.
        const fieldId = `entity-field:${encodeURIComponent(globalId)}:${encodeURIComponent(key)}`;
        const term = document.createElement('dt');
        term.id = `${fieldId}:label`;
        term.textContent = fieldLabel(field, getLocale());
        term.title = key;
        term.dataset.field = key;
        // A field the entity says is editable is edited as the datatype it gives, whatever the facade declares.
        if (field.editable) {
          term.dataset.editable = 'true';
          term.dataset.datatype = field.datatype ?? '';
          if (field.options?.length) term.dataset.options = JSON.stringify(field.options);
        }
        const detail = document.createElement('dd');
        detail.id = `${fieldId}:value`;
        detail.setAttribute('aria-labelledby', term.id);
        if (field.values.length === 0) {
          detail.className = 'entity-empty';
          detail.textContent = '-';
        } else if (field.values.length === 1 && /^(true|false)$/i.test(field.values[0])) {
          // A yes or no is a check box, checked for yes, as the editor draws it, and not the word the data source keeps.
          const mark = document.createElement('input');
          mark.type = 'checkbox';
          mark.className = 'entity-boolean';
          mark.disabled = true;
          mark.checked = field.values[0].toLowerCase() === 'true';
          mark.setAttribute('aria-label', field.values[0]);
          detail.append(mark);
        } else if (field.values.length === 1) {
          detail.textContent = field.values[0];
        } else {
          const values = document.createElement('ul');
          for (const value of field.values) {
            const entry = document.createElement('li');
            entry.textContent = value;
            values.append(entry);
          }
          detail.append(values);
        }
        fields.append(term, detail);
      }
      return fields;
    };
    const fields = drawFields(item.fields.filter((field) => !field.group));
    const blocks = [...new Set(item.fields.flatMap((field) => (field.group ? [field.group] : [])))].map((title) => {
      // A set is a block that opens and closes, closed until the person opens it; which are open is kept when the tab is drawn again.
      const block = document.createElement('details');
      block.className = 'entity-group';
      block.open = openGroups.has(title);
      block.addEventListener('toggle', () => {
        if (block.open) openGroups.add(title);
        else openGroups.delete(title);
      });
      const heading = document.createElement('summary');
      heading.className = 'entity-group-title';
      // The set is a technical name, so the translated title carries the name of IFC beside it.
      const translated = nameIn(item.fields.find((field) => field.group === title)?.groupLabels, getLocale());
      heading.textContent = translated ? `${translated} (${title})` : title;
      block.append(heading, drawFields(item.fields.filter((field) => field.group === title)));
      return block;
    });

    root.replaceChildren(actions, header, fields, ...blocks, related.element);
    related.draw();
    applyTranslations(root);
    // The first time, and when the person asks to read it again, the fields that are likely to change
    // wait behind a skeleton: the facade setup, or the answer, takes them off.
    if (skeleton) {
      skeleton = false;
      markPending(root, likelyLazy(item));
    }
    announce();
  };

  /** The facade setup starts once the tab is mounted and the entity is drawn: it works on the fields it finds. */
  let mountedDone = false;
  let announced = false;
  const announce = (): void => {
    if (announced || !mountedDone || root.dataset.state !== 'ready') return;
    announced = true;
    eventBus.publish('presentation.main.panel.entity.opened', SOURCE, { id: globalId, panelId: root.id });
  };

  let readFailed = false;
  let skeleton = true;
  render();

  const unsubscribers = [
    // The lists were read again: the entity is what the CLI answered last.
    eventBus.subscribe('presentation.container.entities.found', render),
    // An addon knows something new that decides which of its buttons are on the bar.
    eventBus.subscribe('presentation.entity.actions.changed', render),
    // One entity was read again, maybe this one.
    eventBus.subscribe('presentation.container.entity.found', render),
    // The lists could not be read: what is not there is missing.
    eventBus.subscribe('presentation.container.entities.failed', () => { readFailed = true; render(); }),
    eventBus.subscribe('presentation.entity.refresh.requested', ({ payload }) => {
      // While it is edited the fields are not drawn again, so no skeleton is put on them: nothing would take it off.
      if (payload?.id !== globalId || root.dataset.state !== 'ready' || root.dataset.mode === 'editing') return;
      const found = EntityRepository.getInstance().find(globalId);
      if (found) markPending(root, likelyLazy(found.item));
    }),
    eventBus.subscribe('presentation.entity.refresh.failed', ({ payload }) => {
      if (payload?.id === globalId) clearPending(root);
    }),
    onLocaleChange(render),
  ];

  return {
    element: root,
    mounted: () => {
      mountedDone = true;
      announce();
    },
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      related.dispose();
      root.remove();
      eventBus.publish('presentation.main.entity.closed', SOURCE, { id: globalId });
    },
  };
}
