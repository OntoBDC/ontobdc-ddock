import source from './standard_new_entity.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { NewEntityRequest, NewEntityStateEvaluatorPort, NewEntityStateTransitionHandlerPort } from './port';
import { NewEntityProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class NewEntityStateEvaluatorAdapter extends StateEvaluatorAdapter<NewEntityProcessState> implements NewEntityStateEvaluatorPort {}

/** Drives new_entity. */
export class NewEntityStateTransitionHandler extends StateTransitionHandlerAdapter<NewEntityProcessState> implements NewEntityStateTransitionHandlerPort {
  static readonly NAME = 'new_entity';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.container.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'NewEntityProcessStatePort';
  static readonly FINAL_STATE = NewEntityProcessState.ENTITY_NEW_TAB_OPENED;

  constructor(request: NewEntityRequest) {
    super({
      name: NewEntityStateTransitionHandler.NAME,
      capabilityIdPrefix: NewEntityStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: NewEntityStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: NewEntityProcessState,
      capabilities: capabilityImports,
      evaluator: NewEntityStateEvaluatorAdapter,
    }, {
      entityType: request.entityType,
      group: request.group,
      values: JSON.stringify(request.values ?? {}),
      reference: request.reference ? JSON.stringify(request.reference) : undefined,
    });
  }

  execute(): Promise<NewEntityProcessState> {
    return this.run(() => this.currentState);
  }
}
