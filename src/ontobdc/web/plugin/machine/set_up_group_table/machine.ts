import source from './standard_set_up_group_table.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { SetUpGroupTableRequest, SetUpGroupTableStateEvaluatorPort, SetUpGroupTableStateTransitionHandlerPort } from './port';
import { SetUpGroupTableProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class SetUpGroupTableStateEvaluatorAdapter extends StateEvaluatorAdapter<SetUpGroupTableProcessState> implements SetUpGroupTableStateEvaluatorPort {}

/** Drives set_up_group_table. */
export class SetUpGroupTableStateTransitionHandler extends StateTransitionHandlerAdapter<SetUpGroupTableProcessState> implements SetUpGroupTableStateTransitionHandlerPort {
  static readonly NAME = 'set_up_group_table';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.web.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'SetUpGroupTableProcessStatePort';
  static readonly FINAL_STATE = SetUpGroupTableProcessState.TABLE_LISTING_RESOLVED;

  constructor(request: SetUpGroupTableRequest) {
    super({
      name: SetUpGroupTableStateTransitionHandler.NAME,
      capabilityIdPrefix: SetUpGroupTableStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: SetUpGroupTableStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: SetUpGroupTableProcessState,
      capabilities: capabilityImports,
      evaluator: SetUpGroupTableStateEvaluatorAdapter,
    }, { id: request.id, panelId: request.panelId });
  }

  execute(): Promise<SetUpGroupTableProcessState> {
    return this.run(() => this.currentState);
  }
}
