import source from './standard_set_up_entity_facade.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { SetUpEntityFacadeRequest, SetUpEntityFacadeStateEvaluatorPort, SetUpEntityFacadeStateTransitionHandlerPort } from './port';
import { SetUpEntityFacadeProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class SetUpEntityFacadeStateEvaluatorAdapter extends StateEvaluatorAdapter<SetUpEntityFacadeProcessState> implements SetUpEntityFacadeStateEvaluatorPort {}

/** Drives set_up_entity_facade. */
export class SetUpEntityFacadeStateTransitionHandler extends StateTransitionHandlerAdapter<SetUpEntityFacadeProcessState> implements SetUpEntityFacadeStateTransitionHandlerPort {
  static readonly NAME = 'set_up_entity_facade';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.web.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'SetUpEntityFacadeProcessStatePort';
  static readonly FINAL_STATE = SetUpEntityFacadeProcessState.ENTITY_SUBCLASSES_RESOLVED;

  constructor(request: SetUpEntityFacadeRequest) {
    super({
      name: SetUpEntityFacadeStateTransitionHandler.NAME,
      capabilityIdPrefix: SetUpEntityFacadeStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: SetUpEntityFacadeStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: SetUpEntityFacadeProcessState,
      capabilities: capabilityImports,
      evaluator: SetUpEntityFacadeStateEvaluatorAdapter,
    }, { id: request.id, panelId: request.panelId });
  }

  execute(): Promise<SetUpEntityFacadeProcessState> {
    return this.run(() => this.currentState);
  }
}
