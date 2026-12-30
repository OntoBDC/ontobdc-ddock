import { validateGraphQuery } from '@/ontobdc/assistant/adapter/graph-query-compose';
import type { GraphQueryComposition, OntologyIndex } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Validates the composed query against the schema. */
export class GraphQueryValidatedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_validated',
    description: 'Validate the composed query against the schema.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const index = context.etl.read(context.machine, context.requestId, 'graph_query_ontology_prepared')?.result as OntologyIndex | undefined;
    const composed = context.etl.read(context.machine, context.requestId, 'graph_query_composed')?.result as GraphQueryComposition | undefined;
    if (!index) throw new Error('The graph query of the assistant has no ontology index.');
    if (!composed?.sparql) throw new Error('The graph query of the assistant has no composed query.');
    validateGraphQuery(composed.sparql, index);
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { sparql: composed.sparql },
      result: composed,
    });
  }
}
