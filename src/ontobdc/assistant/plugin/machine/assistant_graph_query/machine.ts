import source from './standard_assistant_graph_query.yaml?raw';
import { bindGraphQueryPorts, currentGraphQueryPorts, releaseGraphQueryPorts } from '@/ontobdc/assistant/adapter/graph-query-ports';
import type {
  AssistantGraphQueryResult,
  AssistantGraphQueryTurn,
  GraphQueryComposition,
  GraphQueryLink,
  OntologyIndex,
} from '@/ontobdc/assistant/domain/model/graph-query-turn';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { MachineContext } from '@/ontobdc/shared/domain/model/worker';
import type {
  AssistantGraphQueryContext,
  AssistantGraphQueryStateEvaluatorPort,
  AssistantGraphQueryStateTransitionHandlerPort,
} from './port';
import { AssistantGraphQueryProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

const receivedOf = (context: MachineContext): AssistantGraphQueryTurn | undefined => context.etl.read(
  AssistantGraphQueryStateTransitionHandler.NAME, context.requestId, AssistantGraphQueryProcessState.GRAPH_QUERY_RECEIVED.name,
)?.result as AssistantGraphQueryTurn | undefined;

const indexOf = (context: MachineContext): OntologyIndex | undefined => context.etl.read(
  AssistantGraphQueryStateTransitionHandler.NAME, context.requestId, AssistantGraphQueryProcessState.GRAPH_QUERY_ONTOLOGY_PREPARED.name,
)?.result as OntologyIndex | undefined;

const linkedOf = (context: MachineContext): GraphQueryLink | undefined => context.etl.read(
  AssistantGraphQueryStateTransitionHandler.NAME, context.requestId, AssistantGraphQueryProcessState.GRAPH_QUERY_LINKED.name,
)?.result as GraphQueryLink | undefined;

const composedOf = (context: MachineContext): GraphQueryComposition | undefined => context.etl.read(
  AssistantGraphQueryStateTransitionHandler.NAME, context.requestId, AssistantGraphQueryProcessState.GRAPH_QUERY_COMPOSED.name,
)?.result as GraphQueryComposition | undefined;

class AssistantGraphQueryStateEvaluatorAdapter extends StateEvaluatorAdapter<AssistantGraphQueryProcessState> implements AssistantGraphQueryStateEvaluatorPort {}

/** Drives a graph-query turn of the assistant. */
export class AssistantGraphQueryStateTransitionHandler extends StateTransitionHandlerAdapter<AssistantGraphQueryProcessState> implements AssistantGraphQueryStateTransitionHandlerPort {
  static readonly NAME = 'assistant_graph_query';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.assistant.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'AssistantGraphQueryProcessStatePort';

  /**
   * After the ontology is prepared, link when a container graph is open, unmatched otherwise.
   * After linking, compose when terms matched, clarify when they compete, unmatched when nothing did.
   * After composing, validate a query, unmatched when none could be built.
   */
  override canTransitTo(toState: AssistantGraphQueryProcessState): boolean | Promise<boolean> {
    if (this.currentState === AssistantGraphQueryProcessState.GRAPH_QUERY_ONTOLOGY_PREPARED) {
      const index = indexOf(this.context);
      if (!index) throw new Error('The graph query ontology was prepared without leaving a result.');
      if (toState === AssistantGraphQueryProcessState.GRAPH_QUERY_LINKED) return index.containerOpen && index.terms.length > 0 && this.currentState !== toState;
      if (toState === AssistantGraphQueryProcessState.GRAPH_QUERY_UNMATCHED) return (!index.containerOpen || index.terms.length === 0) && this.currentState !== toState;
    }
    if (this.currentState === AssistantGraphQueryProcessState.GRAPH_QUERY_LINKED) {
      const linked = linkedOf(this.context);
      if (!linked) throw new Error('The graph query was linked without leaving a result.');
      if (toState === AssistantGraphQueryProcessState.GRAPH_QUERY_CLARIFIED) return linked.ambiguous !== null && this.currentState !== toState;
      if (toState === AssistantGraphQueryProcessState.GRAPH_QUERY_COMPOSED) return linked.ambiguous === null && linked.matched && this.currentState !== toState;
      if (toState === AssistantGraphQueryProcessState.GRAPH_QUERY_UNMATCHED) return linked.ambiguous === null && !linked.matched && this.currentState !== toState;
    }
    if (this.currentState === AssistantGraphQueryProcessState.GRAPH_QUERY_COMPOSED) {
      const composed = composedOf(this.context);
      if (!composed) throw new Error('The graph query was composed without leaving a result.');
      if (toState === AssistantGraphQueryProcessState.GRAPH_QUERY_VALIDATED) return composed.status === 'composed' && this.currentState !== toState;
      if (toState === AssistantGraphQueryProcessState.GRAPH_QUERY_UNMATCHED) return composed.status !== 'composed' && this.currentState !== toState;
    }
    return super.canTransitTo(toState);
  }

  constructor(context: AssistantGraphQueryContext) {
    super({
      name: AssistantGraphQueryStateTransitionHandler.NAME,
      capabilityIdPrefix: AssistantGraphQueryStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: AssistantGraphQueryStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: AssistantGraphQueryProcessState,
      capabilities: capabilityImports,
      evaluator: AssistantGraphQueryStateEvaluatorAdapter,
    }, context.parameters, context.requestId, context.etl);
    bindGraphQueryPorts(context.requestId, context.ports ?? currentGraphQueryPorts());
  }

  execute(): Promise<AssistantGraphQueryResult> {
    if (!this.context.requestId.trim()) throw new Error('The graph query of the assistant has no requestId.');
    return this.run(() => {
      const received = receivedOf(this.context);
      if (!received) throw new Error('The graph query of the assistant ended without the prompt.');
      if (this.currentState === AssistantGraphQueryProcessState.GRAPH_QUERY_ANSWERED) {
        const answered = this.context.etl.read(AssistantGraphQueryStateTransitionHandler.NAME, this.context.requestId, AssistantGraphQueryProcessState.GRAPH_QUERY_ANSWERED.name);
        const reply = (answered?.result as { reply?: string; sparql?: string } | undefined);
        return { ...received, matched: true, clarified: false, sparql: reply?.sparql ?? null, reply: reply?.reply ?? null };
      }
      if (this.currentState === AssistantGraphQueryProcessState.GRAPH_QUERY_CLARIFIED) {
        const clarified = this.context.etl.read(AssistantGraphQueryStateTransitionHandler.NAME, this.context.requestId, AssistantGraphQueryProcessState.GRAPH_QUERY_CLARIFIED.name);
        const reply = (clarified?.result as { reply?: string } | undefined);
        return { ...received, matched: true, clarified: true, sparql: null, reply: reply?.reply ?? null };
      }
      if (this.currentState === AssistantGraphQueryProcessState.GRAPH_QUERY_UNMATCHED) {
        return { ...received, matched: false, clarified: false, sparql: null, reply: null };
      }
      throw new Error('The graph query of the assistant ended without a final state.');
    }).finally(() => {
      releaseGraphQueryPorts(this.context.requestId);
    });
  }
}
