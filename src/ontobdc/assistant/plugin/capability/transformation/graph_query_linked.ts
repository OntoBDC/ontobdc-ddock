import { linkQuestion } from '@/ontobdc/assistant/adapter/graph-query-link';
import { detectOperators, operatorPhraseList } from '@/ontobdc/assistant/adapter/graph-query-operators';
import { graphQueryPortsOf } from '@/ontobdc/assistant/adapter/graph-query-ports';
import type { AssistantGraphQueryTurn, GraphQueryLink, OntologyIndex } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Links the spans of the question to the terms of the ontology index. */
export class GraphQueryLinkedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.graph_query_linked',
    description: 'Link the spans of the question to the terms of the ontology index.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const turn = context.etl.read(context.machine, context.requestId, 'graph_query_received')?.result as AssistantGraphQueryTurn | undefined;
    const index = context.etl.read(context.machine, context.requestId, 'graph_query_ontology_prepared')?.result as OntologyIndex | undefined;
    if (!turn?.text || !turn.language) throw new Error('The graph query of the assistant has no received prompt.');
    if (!index) throw new Error('The graph query of the assistant has no ontology index.');
    const ports = graphQueryPortsOf(context.requestId);
    const phrases = ports.operators(turn.language);
    const operators = detectOperators(turn.text, phrases);
    const reading = await linkQuestion(turn.text, index, ports.embedder, ports.minimumScore, operatorPhraseList(phrases));
    const linked: GraphQueryLink = {
      matched: reading.linked.length > 0,
      linked: reading.linked,
      ambiguous: reading.ambiguous,
      operators,
    };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { matched: linked.matched, linked: linked.linked.length },
      result: linked,
    });
  }
}
