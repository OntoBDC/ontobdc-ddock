import { graphQueryClarify } from '@/ontobdc/assistant/adapter/graph-query-reply';
import { localName } from '@/ontobdc/assistant/adapter/graph-query-text';
import type { AssistantGraphQueryTurn, GraphQueryLink } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_graph_query';

/** Asks a short clarifying question when two terms still compete. */
export class GraphQueryClarifiedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_clarified',
    description: 'Ask a short clarifying question when two terms still compete.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const turn = context.etl.read(context.machine, context.requestId, 'graph_query_received')?.result as AssistantGraphQueryTurn | undefined;
    const linked = context.etl.read(context.machine, context.requestId, 'graph_query_linked')?.result as GraphQueryLink | undefined;
    if (!turn?.language) throw new Error('The graph query of the assistant has no received prompt.');
    if (!linked?.ambiguous?.length) throw new Error('The graph query of the assistant has no competing terms.');
    const labels = [...new Set(linked.ambiguous.map((item) => item.term.surfaces[0]?.text ?? localName(item.term.iri)))];
    const reply = graphQueryClarify(labels);
    eventBus.publish('presentation.assistant.reply.requested', SOURCE, { text: reply });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { reply },
      result: { reply },
    });
  }
}
