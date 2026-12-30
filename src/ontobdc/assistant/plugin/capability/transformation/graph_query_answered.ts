import { graphQueryReply } from '@/ontobdc/assistant/adapter/graph-query-reply';
import { graphQueryPortsOf } from '@/ontobdc/assistant/adapter/graph-query-ports';
import type {
  AssistantGraphQueryTurn,
  GraphQueryComposition,
  GraphQueryLink,
  GraphQueryRows,
} from '@/ontobdc/assistant/domain/model/graph-query-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'assistant_graph_query';

/** Publishes the assistant reply with the data of the query. */
export class GraphQueryAnsweredCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_answered',
    description: 'Publish the assistant reply with the data of the query.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const turn = context.etl.read(context.machine, context.requestId, 'graph_query_received')?.result as AssistantGraphQueryTurn | undefined;
    const linked = context.etl.read(context.machine, context.requestId, 'graph_query_linked')?.result as GraphQueryLink | undefined;
    const composed = context.etl.read(context.machine, context.requestId, 'graph_query_composed')?.result as GraphQueryComposition | undefined;
    const rows = context.etl.read(context.machine, context.requestId, 'graph_query_executed')?.result as GraphQueryRows | undefined;
    if (!turn) throw new Error('The graph query of the assistant has no received prompt.');
    if (!linked) throw new Error('The graph query of the assistant has no linked terms.');
    if (!composed?.sparql) throw new Error('The graph query of the assistant has no composed query.');
    if (!rows) throw new Error('The graph query of the assistant has no rows.');
    const reply = graphQueryReply(composed, linked.operators, rows, graphQueryPortsOf(context.requestId).shown);
    eventBus.publish('presentation.assistant.reply.requested', SOURCE, {
      text: reply,
      audit: composed.sparql,
      auditLabel: translate('assistant.graphQuery.sparql'),
    });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { reply },
      result: { reply, sparql: composed.sparql },
    });
  }
}
