import { markPending } from '@/ontobdc/shared/adapter/facade-labels';
import { maskFor } from '@/ontobdc/shared/adapter/mask_by_datatype';
import { VISUALIZATION_BY_IRI } from '@/ontobdc/shared/adapter/visualization_by_iri';
import { loadEntityFacade } from '@/ontobdc/shared/adapter/entity-facade-loader';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

export class EntityFacadeFoundCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.web.plugin.capability.transformation.target.entity_facade_found',
    description: 'Inspect the entity facade in BrasidataCenter through the command execution pipeline.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const { id, panelId } = context.parameters;
    if (!id) throw new Error('Entity facade lookup requires an entity id.');
    const entityType = EntityRepository.getInstance().find(id)?.item.type;
    if (!entityType) throw new Error(`The entity ${id} has no known type for facade lookup.`);
    const { facade, command } = await loadEntityFacade(entityType, 'entity_facade_found');
    // A facade the repository already had was seen by the tab of an entity of its type: only a new one changes what the next states do.
    if (command !== null) {
      // The fields the next states change are drawn as a skeleton until they have.
      const panelElement = panelId ? globalThis.document?.getElementById(panelId) ?? null : null;
      if (panelElement) {
        const lazy = new Map<string, 'text' | 'visual'>();
        for (const field of facade.fields) {
          const iri = field.alternative_visualization?.iri;
          if (iri !== undefined && Object.hasOwn(VISUALIZATION_BY_IRI, iri)) lazy.set(field.identifier, 'visual');
          else if (maskFor(field.datatype) !== undefined && Object.keys(field.formats ?? {}).length > 0) lazy.set(field.identifier, 'text');
        }
        markPending(panelElement, lazy);
      }
    }

    context.etl.write('set_up_entity_facade', context.requestId, context.state, {
      phase: 'done', entity: { id, panelId, entityType }, result: { facade, command },
    });
  }
}
