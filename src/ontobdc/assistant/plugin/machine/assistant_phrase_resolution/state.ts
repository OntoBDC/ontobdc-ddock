import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { AssistantPhraseResolutionProcessStatePort } from './port';

/**
 * The states a phrase resolution of the assistant passes through. It is a run fact, kept in the ETL of the turn
 * and gone when the turn ends; nothing of a turn is a model or disk fact.
 */
export class AssistantPhraseResolutionProcessState extends ProcessStateAdapter implements AssistantPhraseResolutionProcessStatePort {
  static readonly UNDEFINED = new AssistantPhraseResolutionProcessState('__undefined__');
  static readonly PHRASE_RECEIVED = new AssistantPhraseResolutionProcessState('__phrase_received__');
  static readonly PHRASE_CANDIDATES_PREPARED = new AssistantPhraseResolutionProcessState('__phrase_candidates_prepared__');
  static readonly PHRASE_CANDIDATES_SCORED = new AssistantPhraseResolutionProcessState('__phrase_candidates_scored__');
  static readonly PHRASE_PARAMETERS_RESOLVED = new AssistantPhraseResolutionProcessState('__phrase_parameters_resolved__');
  static readonly PHRASE_SUGGESTIONS_SHOWN = new AssistantPhraseResolutionProcessState('__phrase_suggestions_shown__');
  static readonly PHRASE_EXECUTED = new AssistantPhraseResolutionProcessState('__phrase_executed__');
  static readonly PHRASE_UNMATCHED = new AssistantPhraseResolutionProcessState('__phrase_unmatched__');

  static getState(state: string): AssistantPhraseResolutionProcessState {
    return ProcessStateAdapter.named([
      AssistantPhraseResolutionProcessState.UNDEFINED,
      AssistantPhraseResolutionProcessState.PHRASE_RECEIVED,
      AssistantPhraseResolutionProcessState.PHRASE_CANDIDATES_PREPARED,
      AssistantPhraseResolutionProcessState.PHRASE_CANDIDATES_SCORED,
      AssistantPhraseResolutionProcessState.PHRASE_PARAMETERS_RESOLVED,
      AssistantPhraseResolutionProcessState.PHRASE_SUGGESTIONS_SHOWN,
      AssistantPhraseResolutionProcessState.PHRASE_EXECUTED,
      AssistantPhraseResolutionProcessState.PHRASE_UNMATCHED,
    ], state);
  }
}
