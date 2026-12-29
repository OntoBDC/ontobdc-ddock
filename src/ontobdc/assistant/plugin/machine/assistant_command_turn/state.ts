import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { AssistantCommandTurnProcessStatePort } from './port';

/**
 * The states a command turn of the assistant passes through. It is a run fact, kept in the ETL of the turn
 * and gone when the turn ends; nothing of a turn is a model or disk fact.
 */
export class AssistantCommandTurnProcessState extends ProcessStateAdapter implements AssistantCommandTurnProcessStatePort {
  static readonly UNDEFINED = new AssistantCommandTurnProcessState('__undefined__');
  static readonly MESSAGE_RECEIVED = new AssistantCommandTurnProcessState('__message_received__');
  static readonly COMMAND_IDENTIFIED = new AssistantCommandTurnProcessState('__command_identified__');
  static readonly COMMAND_EXECUTED = new AssistantCommandTurnProcessState('__command_executed__');
  static readonly COMMAND_FINISHED_SUCCESSFULLY = new AssistantCommandTurnProcessState('__command_finished_successfully__');
  static readonly COMMAND_HELP_SHOWN = new AssistantCommandTurnProcessState('__command_help_shown__');

  static getState(state: string): AssistantCommandTurnProcessState {
    return ProcessStateAdapter.named([
      AssistantCommandTurnProcessState.UNDEFINED,
      AssistantCommandTurnProcessState.MESSAGE_RECEIVED,
      AssistantCommandTurnProcessState.COMMAND_IDENTIFIED,
      AssistantCommandTurnProcessState.COMMAND_EXECUTED,
      AssistantCommandTurnProcessState.COMMAND_FINISHED_SUCCESSFULLY,
      AssistantCommandTurnProcessState.COMMAND_HELP_SHOWN,
    ], state);
  }
}
