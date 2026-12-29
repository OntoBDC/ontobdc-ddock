import source from './standard_local_command_execution.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { MachineContext } from '@/ontobdc/shared/domain/model/worker';
import type { CommandExecutionResult } from '@/ontobdc/shared/domain/model/command-execution';
import type { LocalCommandExecutionOutcome, LocalCommandExecutionRequest, LocalCommandExecutionStateEvaluatorPort, LocalCommandExecutionStateTransitionHandlerPort } from './port';
import { LocalCommandExecutionProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

/** What the run of the command left, once it ran. */
const resultOf = (context: MachineContext): CommandExecutionResult | undefined => context.etl.read(
  LocalCommandExecutionStateTransitionHandler.NAME, context.requestId, LocalCommandExecutionProcessState.COMMAND_RUNNABLE_ON_PYODIDE.name,
)?.result as CommandExecutionResult | undefined;

class LocalCommandExecutionStateEvaluatorAdapter extends StateEvaluatorAdapter<LocalCommandExecutionProcessState> implements LocalCommandExecutionStateEvaluatorPort {
  /** The two ends have no capability: the result the run recorded says which one holds. */
  override async holds(state: LocalCommandExecutionProcessState, context: MachineContext): Promise<boolean> {
    const succeeded = state === LocalCommandExecutionProcessState.COMMAND_FINISHED_SUCCESSFULLY;
    if (!succeeded && state !== LocalCommandExecutionProcessState.COMMAND_FINISHED_WITH_FAILURE) return super.holds(state, context);
    const result = resultOf(context);
    return result !== undefined && (result.success === true) === succeeded;
  }
}

/** Drives local_command_execution. */
export class LocalCommandExecutionStateTransitionHandler extends StateTransitionHandlerAdapter<LocalCommandExecutionProcessState> implements LocalCommandExecutionStateTransitionHandlerPort {
  static readonly NAME = 'local_command_execution';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.run.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'LocalCommandExecutionProcessStatePort';

  /** The two ends are open only to the one the recorded result says. */
  override canTransitTo(toState: LocalCommandExecutionProcessState): boolean | Promise<boolean> {
    if (toState === LocalCommandExecutionProcessState.COMMAND_FINISHED_SUCCESSFULLY || toState === LocalCommandExecutionProcessState.COMMAND_FINISHED_WITH_FAILURE) {
      return this.evaluator.holds(toState, this.context);
    }
    return super.canTransitTo(toState);
  }

  constructor(request: LocalCommandExecutionRequest) {
    super({
      name: LocalCommandExecutionStateTransitionHandler.NAME,
      capabilityIdPrefix: LocalCommandExecutionStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: LocalCommandExecutionStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: LocalCommandExecutionProcessState,
      capabilities: capabilityImports,
      evaluator: LocalCommandExecutionStateEvaluatorAdapter,
    }, { requestId: request.requestId, command: request.command, container: request.container });
  }

  execute(): Promise<LocalCommandExecutionOutcome> {
    return this.run(() => {
      const result = resultOf(this.context);
      if (!result) throw new Error('The command finished without leaving a result.');
      return { state: this.currentState, result };
    });
  }
}
