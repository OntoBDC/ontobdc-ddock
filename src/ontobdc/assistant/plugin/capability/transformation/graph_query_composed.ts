import { composeGraphQuery } from '@/ontobdc/assistant/adapter/graph-query-compose';
import type { AssistantGraphQueryTurn, GraphQueryComposition, GraphQueryLink, OntologyIndex } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Stitches the linked terms into a SPARQL query. */
export class GraphQueryComposedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_composed',
    description: 'Stitch the linked terms into a SPARQL query.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const turn = context.etl.read(context.machine, context.requestId, 'graph_query_received')?.result as AssistantGraphQueryTurn | undefined;
    const index = context.etl.read(context.machine, context.requestId, 'graph_query_ontology_prepared')?.result as OntologyIndex | undefined;
    const linked = context.etl.read(context.machine, context.requestId, 'graph_query_linked')?.result as GraphQueryLink | undefined;
    if (!turn?.language) throw new Error('The graph query of the assistant has no received prompt.');
    if (!index) throw new Error('The graph query of the assistant has no ontology index.');
    if (!linked?.matched) throw new Error('The graph query of the assistant has no linked terms.');
    const composed: GraphQueryComposition = composeGraphQuery(linked.linked, linked.operators, index, turn.language);
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { status: composed.status },
      result: composed,
    });
  }
}
