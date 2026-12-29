import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { AssistantIntentResolutionProcessStatePort } from './port';

/**
 * The states an intent resolution of the assistant passes through. It is a run fact, kept in the ETL of the turn
 * and gone when the turn ends; nothing of a turn is a model or disk fact.
 */
export class AssistantIntentResolutionProcessState extends ProcessStateAdapter implements AssistantIntentResolutionProcessStatePort {
  static readonly UNDEFINED = new AssistantIntentResolutionProcessState('__undefined__');
  static readonly PROMPT_RECEIVED = new AssistantIntentResolutionProcessState('__prompt_received__');
  static readonly CANDIDATES_PREPARED = new AssistantIntentResolutionProcessState('__candidates_prepared__');
  static readonly CANDIDATES_SCORED = new AssistantIntentResolutionProcessState('__candidates_scored__');
  static readonly COMMANDS_RESOLVED = new AssistantIntentResolutionProcessState('__commands_resolved__');
  static readonly SUGGESTIONS_SHOWN = new AssistantIntentResolutionProcessState('__suggestions_shown__');
  static readonly INTENT_EXECUTED = new AssistantIntentResolutionProcessState('__intent_executed__');
  static readonly INTENT_UNMATCHED = new AssistantIntentResolutionProcessState('__intent_unmatched__');

  static getState(state: string): AssistantIntentResolutionProcessState {
    return ProcessStateAdapter.named([
      AssistantIntentResolutionProcessState.UNDEFINED,
      AssistantIntentResolutionProcessState.PROMPT_RECEIVED,
      AssistantIntentResolutionProcessState.CANDIDATES_PREPARED,
      AssistantIntentResolutionProcessState.CANDIDATES_SCORED,
      AssistantIntentResolutionProcessState.COMMANDS_RESOLVED,
      AssistantIntentResolutionProcessState.SUGGESTIONS_SHOWN,
      AssistantIntentResolutionProcessState.INTENT_EXECUTED,
      AssistantIntentResolutionProcessState.INTENT_UNMATCHED,
    ], state);
  }
}
