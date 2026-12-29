import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { LocalCommandExecutionProcessStatePort } from './port';

/** The states of running a command in the Python runtime of the browser. */
export class LocalCommandExecutionProcessState extends ProcessStateAdapter implements LocalCommandExecutionProcessStatePort {
  static readonly UNDEFINED = new LocalCommandExecutionProcessState('__undefined__');
  static readonly COMMAND_RECEIVED = new LocalCommandExecutionProcessState('__command_received__');
  static readonly COMMAND_RUNNABLE_ON_PYODIDE = new LocalCommandExecutionProcessState('__command_runnable_on_pyodide__');
  static readonly COMMAND_FINISHED_SUCCESSFULLY = new LocalCommandExecutionProcessState('__command_finished_successfully__');
  static readonly COMMAND_FINISHED_WITH_FAILURE = new LocalCommandExecutionProcessState('__command_finished_with_failure__');

  static getState(state: string): LocalCommandExecutionProcessState {
    return ProcessStateAdapter.named([
      LocalCommandExecutionProcessState.UNDEFINED,
      LocalCommandExecutionProcessState.COMMAND_RECEIVED,
      LocalCommandExecutionProcessState.COMMAND_RUNNABLE_ON_PYODIDE,
      LocalCommandExecutionProcessState.COMMAND_FINISHED_SUCCESSFULLY,
      LocalCommandExecutionProcessState.COMMAND_FINISHED_WITH_FAILURE,
    ], state);
  }
}
