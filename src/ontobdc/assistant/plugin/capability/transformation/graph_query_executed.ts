import { graphQueryPortsOf } from '@/ontobdc/assistant/adapter/graph-query-ports';
import type { GraphQueryComposition, GraphQueryRows } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Runs the validated query against the graphs of the container. */
export class GraphQueryExecutedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_executed',
    description: 'Run the validated query against the graphs of the container.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const composed = context.etl.read(context.machine, context.requestId, 'graph_query_validated')?.result as GraphQueryComposition | undefined;
    if (!composed?.sparql) throw new Error('The graph query of the assistant has no validated query.');
    const rows: GraphQueryRows = await graphQueryPortsOf(context.requestId).execute.run(composed.sparql);
    if (!rows || !Array.isArray(rows.columns) || !Array.isArray(rows.rows)) throw new Error('The graph query answered something other than rows.');
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { rows: rows.rows.length },
      result: rows,
    });
  }
}
