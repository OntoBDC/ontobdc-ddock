import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { AssistantMobileWelcomeProcessStatePort } from './port';

/**
 * The states a mobile welcome of the assistant passes through. It is a run fact, kept in the ETL of the welcome
 * and gone when the welcome ends; nothing of a welcome is a model or disk fact.
 */
export class AssistantMobileWelcomeProcessState extends ProcessStateAdapter implements AssistantMobileWelcomeProcessStatePort {
  static readonly UNDEFINED = new AssistantMobileWelcomeProcessState('__undefined__');
  static readonly WELCOME_RECEIVED = new AssistantMobileWelcomeProcessState('__welcome_received__');
  static readonly WELCOME_FOUND = new AssistantMobileWelcomeProcessState('__welcome_found__');
  static readonly WELCOME_SHOWN = new AssistantMobileWelcomeProcessState('__welcome_shown__');

  static getState(state: string): AssistantMobileWelcomeProcessState {
    return ProcessStateAdapter.named([
      AssistantMobileWelcomeProcessState.UNDEFINED,
      AssistantMobileWelcomeProcessState.WELCOME_RECEIVED,
      AssistantMobileWelcomeProcessState.WELCOME_FOUND,
      AssistantMobileWelcomeProcessState.WELCOME_SHOWN,
    ], state);
  }
}
