import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { AssistantGraphQueryProcessStatePort } from './port';

/**
 * The states a graph-query turn of the assistant passes through. It is a run fact, kept in the ETL of the turn
 * and gone when the turn ends; nothing of a turn is a model or disk fact.
 */
export class AssistantGraphQueryProcessState extends ProcessStateAdapter implements AssistantGraphQueryProcessStatePort {
  static readonly UNDEFINED = new AssistantGraphQueryProcessState('__undefined__');
  static readonly GRAPH_QUERY_RECEIVED = new AssistantGraphQueryProcessState('__graph_query_received__');
  static readonly GRAPH_QUERY_ONTOLOGY_PREPARED = new AssistantGraphQueryProcessState('__graph_query_ontology_prepared__');
  static readonly GRAPH_QUERY_LINKED = new AssistantGraphQueryProcessState('__graph_query_linked__');
  static readonly GRAPH_QUERY_COMPOSED = new AssistantGraphQueryProcessState('__graph_query_composed__');
  static readonly GRAPH_QUERY_VALIDATED = new AssistantGraphQueryProcessState('__graph_query_validated__');
  static readonly GRAPH_QUERY_EXECUTED = new AssistantGraphQueryProcessState('__graph_query_executed__');
  static readonly GRAPH_QUERY_ANSWERED = new AssistantGraphQueryProcessState('__graph_query_answered__');
  static readonly GRAPH_QUERY_CLARIFIED = new AssistantGraphQueryProcessState('__graph_query_clarified__');
  static readonly GRAPH_QUERY_UNMATCHED = new AssistantGraphQueryProcessState('__graph_query_unmatched__');

  static getState(state: string): AssistantGraphQueryProcessState {
    return ProcessStateAdapter.named([
      AssistantGraphQueryProcessState.UNDEFINED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_RECEIVED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_ONTOLOGY_PREPARED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_LINKED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_COMPOSED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_VALIDATED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_EXECUTED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_ANSWERED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_CLARIFIED,
      AssistantGraphQueryProcessState.GRAPH_QUERY_UNMATCHED,
    ], state);
  }
}
