import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { AssistantBestOptionsProcessStatePort } from './port';

/**
 * The states a best-options turn of the assistant passes through. It is a run fact, kept in the ETL of the turn
 * and gone when the turn ends; nothing of a turn is a model or disk fact.
 */
export class AssistantBestOptionsProcessState extends ProcessStateAdapter implements AssistantBestOptionsProcessStatePort {
  static readonly UNDEFINED = new AssistantBestOptionsProcessState('__undefined__');
  static readonly OPTIONS_RECEIVED = new AssistantBestOptionsProcessState('__options_received__');
  static readonly OPTIONS_CANDIDATES_PREPARED = new AssistantBestOptionsProcessState('__options_candidates_prepared__');
  static readonly OPTIONS_CANDIDATES_SCORED = new AssistantBestOptionsProcessState('__options_candidates_scored__');
  static readonly OPTIONS_PARAMETERS_RESOLVED = new AssistantBestOptionsProcessState('__options_parameters_resolved__');
  static readonly OPTIONS_SHOWN = new AssistantBestOptionsProcessState('__options_shown__');
  static readonly OPTIONS_UNMATCHED = new AssistantBestOptionsProcessState('__options_unmatched__');

  static getState(state: string): AssistantBestOptionsProcessState {
    return ProcessStateAdapter.named([
      AssistantBestOptionsProcessState.UNDEFINED,
      AssistantBestOptionsProcessState.OPTIONS_RECEIVED,
      AssistantBestOptionsProcessState.OPTIONS_CANDIDATES_PREPARED,
      AssistantBestOptionsProcessState.OPTIONS_CANDIDATES_SCORED,
      AssistantBestOptionsProcessState.OPTIONS_PARAMETERS_RESOLVED,
      AssistantBestOptionsProcessState.OPTIONS_SHOWN,
      AssistantBestOptionsProcessState.OPTIONS_UNMATCHED,
    ], state);
  }
}
