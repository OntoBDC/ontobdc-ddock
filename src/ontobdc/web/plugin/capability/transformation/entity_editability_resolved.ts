import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { entityTypeLabelsOf, entityTypesOf, isEntityReference, isOwned } from '@/ontobdc/shared/adapter/entity-references';
import { keepApplied, nameIn, panelAndFacade } from '@/ontobdc/shared/adapter/facade-labels';
import { getLocale } from '@/ontobdc/shared/plugin/i18n';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'entity_editability_resolved';

/** Per entity panel: what stops the editable fields from being marked, replaced when the tab is set up again. */
const marking = new WeakMap<HTMLElement, () => void>();
/** Per entity panel: what takes the Edit button back to how the tab drew it, replaced when the tab is set up again. */
const enabled = new WeakMap<HTMLElement, () => void>();

/**
 * An entity is editable when its facade declares at least one editable field;
 * a facade that declares none makes it read-only. When it is editable, the Edit
 * button of the tab is enabled, and pressing it publishes
 * `presentation.entity.edit.requested` with the id of the entity. The fields it
 * can change are marked in the tab (`data-editable`, with their datatype, whether
 * they are required and the values they take), for whoever edits them, and again
 * whenever the tab draws its fields again.
 *
 * A field that belongs to some values of the discriminator field only (`applies_to`) is marked with them, and
 * the panel says which field is the discriminator, so the editing shows the field only while the value
 * chosen is one of them. One the entity does not have yet is drawn hidden, so that the editing can bring it in.
 */
export class EntityEditabilityResolvedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.web.plugin.capability.transformation.target.entity_editability_resolved',
    description: 'Enable the Edit button of the entity tab when the facade declares an editable field, and request the edit when it is pressed.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const { panel, facade } = panelAndFacade(context);
    const id = context.parameters.id as string;
    const editable = facade.fields.filter((field) => field.editable === true).map((field) => field.identifier);
    const button = panel.querySelector<HTMLButtonElement>('button[data-action="edit"]');
    if (!button) throw new Error(`The entity panel of ${id} has no Edit button.`);

    const fields = new Map(facade.fields.filter((field) => field.editable === true).map((field) => [field.identifier, field]));
    await keepApplied(panel, marking, () => {
      if (facade.discriminator) panel.dataset.discriminator = facade.discriminator;
      else delete panel.dataset.discriminator;
      const list = panel.querySelector<HTMLElement>('.entity-fields');
      for (const field of fields.values()) {
        if (!field.applies_to?.length || panel.querySelector(`.entity-fields dt[data-field="${CSS.escape(field.identifier)}"]`)) continue;
        if (!list) throw new Error(`The entity panel of ${id} has no list of fields.`);
        const term = document.createElement('dt');
        term.dataset.field = field.identifier;
        term.title = field.identifier;
        term.textContent = nameIn(field.labels, getLocale()) ?? field.identifier;
        term.hidden = true;
        const detail = document.createElement('dd');
        detail.className = 'entity-empty';
        detail.textContent = '-';
        detail.hidden = true;
        list.append(term, detail);
      }
      for (const term of panel.querySelectorAll<HTMLElement>('.entity-fields dt[data-field]')) {
        const field = fields.get(term.dataset.field ?? '');
        if (!field) continue;
        term.dataset.editable = 'true';
        if (field.applies_to?.length) term.dataset.appliesTo = JSON.stringify(field.applies_to);
        term.dataset.datatype = field.datatype ?? '';
        term.dataset.required = String(field.required === true);
        term.dataset.multivalued = String(field.multivalued === true);
        term.dataset.documents = String(field.resource_facade?.fields.some((resource) => resource.identifier === 'title') === true);
        term.dataset.entities = String(isEntityReference(field));
        term.dataset.owned = String(isOwned(field));
        if (isEntityReference(field)) {
          term.dataset.entityTypes = JSON.stringify(entityTypesOf(field));
          term.dataset.entityTypeLabels = JSON.stringify(entityTypeLabelsOf(field));
        }
        if (field.options?.length) term.dataset.options = JSON.stringify(field.options);
        if (field.option_labels) term.dataset.optionLabels = JSON.stringify(field.option_labels);
      }
    });

    enabled.get(panel)?.();
    if (editable.length > 0) {
      const request = (): void => { eventBus.publish('presentation.entity.edit.requested', SOURCE, { id }); };
      button.disabled = false;
      button.addEventListener('click', request);
      enabled.set(panel, () => {
        button.removeEventListener('click', request);
        button.disabled = true;
      });
    }

    context.etl.write('set_up_entity_facade', context.requestId, context.state, {
      phase: 'done',
      entity: { id, panelId: context.parameters.panelId },
      result: { editable: editable.length > 0, fields: editable },
    });
  }
}
