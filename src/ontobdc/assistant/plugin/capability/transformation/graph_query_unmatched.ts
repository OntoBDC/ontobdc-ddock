import type { AssistantGraphQueryTurn } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

const SOURCE = 'assistant_graph_query';

/** Publishes that no confident graph query could be built. */
export class GraphQueryUnmatchedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_unmatched',
    description: 'Publish that no confident graph query could be built.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'graph_query_received')?.result as AssistantGraphQueryTurn | undefined;
    if (!received?.text || !received.language) throw new Error('The graph query of the assistant has no received prompt.');
    eventBus.publish('presentation.assistant.graph_query.unmatched', SOURCE, { text: received.text, language: received.language });
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { text: received.text },
      result: received,
    });
  }
}
