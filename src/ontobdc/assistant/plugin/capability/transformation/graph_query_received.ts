import type { AssistantGraphQueryTurn } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import { AssistantGraphQueryRequestPort as Request } from '@/ontobdc/assistant/plugin/machine/assistant_graph_query/port';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Accepts the unmatched prompt of the person and the language of the graph-query turn. */
export class GraphQueryReceivedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_received',
    description: 'Accept the unmatched prompt of the person and the language of the graph-query turn.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const text = context.parameters[Request.TEXT_KEY]?.trim();
    const language = context.parameters[Request.LANGUAGE_KEY]?.trim();
    if (!text) throw new Error('A prompt with no text cannot be received.');
    if (!language) throw new Error('The graph query of the assistant has no language.');
    const turn: AssistantGraphQueryTurn = { text, language };
    context.etl.write(context.machine, context.requestId, context.state, { phase: 'done', entity: { text }, result: turn });
  }
}
