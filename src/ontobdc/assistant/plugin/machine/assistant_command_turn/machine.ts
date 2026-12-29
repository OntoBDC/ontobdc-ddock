import source from './standard_assistant_command_turn.yaml?raw';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { AssistantCommandTurn, AssistantCommandTurnAnswer, AssistantCommandTurnResult } from '@/ontobdc/assistant/domain/model/command-turn';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import type { MachineContext } from '@/ontobdc/shared/domain/model/worker';
import type { AssistantCommandTurnContext, AssistantCommandTurnStateEvaluatorPort, AssistantCommandTurnStateTransitionHandlerPort } from './port';
import { AssistantCommandTurnProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

const receivedOf = (context: MachineContext): AssistantCommandTurn | undefined => context.etl.read(
  AssistantCommandTurnStateTransitionHandler.NAME, context.requestId, AssistantCommandTurnProcessState.MESSAGE_RECEIVED.name,
)?.result as AssistantCommandTurn | undefined;

const executedOf = (context: MachineContext): CommandExecutionResult | undefined => context.etl.read(
  AssistantCommandTurnStateTransitionHandler.NAME, context.requestId, AssistantCommandTurnProcessState.COMMAND_EXECUTED.name,
)?.result as CommandExecutionResult | undefined;

class AssistantCommandTurnStateEvaluatorAdapter extends StateEvaluatorAdapter<AssistantCommandTurnProcessState> implements AssistantCommandTurnStateEvaluatorPort {}

/** Drives a command turn of the assistant. */
export class AssistantCommandTurnStateTransitionHandler extends StateTransitionHandlerAdapter<AssistantCommandTurnProcessState> implements AssistantCommandTurnStateTransitionHandlerPort {
  static readonly NAME = 'assistant_command_turn';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.assistant.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'AssistantCommandTurnProcessStatePort';

  /** The two ends of a command are open only to the one the recorded result says. */
  override canTransitTo(toState: AssistantCommandTurnProcessState): boolean | Promise<boolean> {
    if (toState === AssistantCommandTurnProcessState.COMMAND_FINISHED_SUCCESSFULLY || toState === AssistantCommandTurnProcessState.COMMAND_HELP_SHOWN) {
      const result = executedOf(this.context);
      if (!result) throw new Error('The command finished without leaving a result.');
      const wanted = (result.success === true) === (toState === AssistantCommandTurnProcessState.COMMAND_FINISHED_SUCCESSFULLY);
      return wanted && this.currentState !== toState;
    }
    return super.canTransitTo(toState);
  }

  constructor(context: AssistantCommandTurnContext) {
    super({
      name: AssistantCommandTurnStateTransitionHandler.NAME,
      capabilityIdPrefix: AssistantCommandTurnStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: AssistantCommandTurnStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: AssistantCommandTurnProcessState,
      capabilities: capabilityImports,
      evaluator: AssistantCommandTurnStateEvaluatorAdapter,
    }, context.parameters, context.requestId, context.etl);
  }

  execute(): Promise<AssistantCommandTurnResult> {
    if (!this.context.requestId.trim()) throw new Error('The command turn of the assistant has no requestId.');
    const thinking = this.context.requestId;
    eventBus.publish('presentation.assistant.thinking.started', AssistantCommandTurnStateTransitionHandler.NAME, { id: thinking });
    return this.run(() => {
      const received = receivedOf(this.context);
      if (!received) throw new Error('The command turn of the assistant ended without the message.');
      if (this.currentState === AssistantCommandTurnProcessState.COMMAND_FINISHED_SUCCESSFULLY) {
        const result = executedOf(this.context);
        if (!result) throw new Error('The command turn of the assistant ended without the answer of the command.');
        return { ...received, command: received.message, result, failed: false };
      }
      if (this.currentState === AssistantCommandTurnProcessState.COMMAND_HELP_SHOWN) {
        const shown = this.context.etl.read(
          AssistantCommandTurnStateTransitionHandler.NAME, this.context.requestId, AssistantCommandTurnProcessState.COMMAND_HELP_SHOWN.name,
        )?.result as AssistantCommandTurnAnswer | undefined;
        if (!shown) throw new Error('The command turn of the assistant ended without the help of the command.');
        return { ...received, command: shown.command, result: shown.result, failed: true, help: shown.help };
      }
      throw new Error('The command turn of the assistant ended without a final state.');
    }).finally(() => {
      eventBus.publish('presentation.assistant.thinking.finished', AssistantCommandTurnStateTransitionHandler.NAME, { id: thinking });
    });
  }
}
