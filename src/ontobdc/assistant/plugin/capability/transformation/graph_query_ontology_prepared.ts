import { graphQueryPortsOf } from '@/ontobdc/assistant/adapter/graph-query-ports';
import type { AssistantGraphQueryTurn, OntologyIndex } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Loads the ontology index of the graphs that are loaded. */
export class GraphQueryOntologyPreparedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_ontology_prepared',
    description: 'Load the ontology index of the graphs that are loaded.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const turn = context.etl.read(context.machine, context.requestId, 'graph_query_received')?.result as AssistantGraphQueryTurn | undefined;
    if (!turn?.text || !turn.language) throw new Error('The graph query of the assistant has no received prompt.');
    const index: OntologyIndex = await graphQueryPortsOf(context.requestId).index.load();
    if (!index || !Array.isArray(index.terms) || !Array.isArray(index.edges) || typeof index.containerOpen !== 'boolean') {
      throw new Error('The ontology index of the graph query is not an index.');
    }
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { terms: index.terms.length, containerOpen: index.containerOpen },
      result: index,
    });
  }
}
