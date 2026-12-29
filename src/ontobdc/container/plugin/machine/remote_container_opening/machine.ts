import source from './standard_remote_container_opening.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { RemoteContainerOpeningRequest, RemoteContainerOpeningStateEvaluatorPort, RemoteContainerOpeningStateTransitionHandlerPort } from './port';
import { RemoteContainerOpeningProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class RemoteContainerOpeningStateEvaluatorAdapter extends StateEvaluatorAdapter<RemoteContainerOpeningProcessState> implements RemoteContainerOpeningStateEvaluatorPort {}

/** Drives remote_container_opening. */
export class RemoteContainerOpeningStateTransitionHandler extends StateTransitionHandlerAdapter<RemoteContainerOpeningProcessState> implements RemoteContainerOpeningStateTransitionHandlerPort {
  static readonly NAME = 'remote_container_opening';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.container.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'RemoteContainerOpeningProcessStatePort';
  static readonly FINAL_STATE = RemoteContainerOpeningProcessState.REMOTE_CONTAINER_OPENED;

  constructor(request: RemoteContainerOpeningRequest) {
    super({
      name: RemoteContainerOpeningStateTransitionHandler.NAME,
      capabilityIdPrefix: RemoteContainerOpeningStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: RemoteContainerOpeningStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: RemoteContainerOpeningProcessState,
      capabilities: capabilityImports,
      evaluator: RemoteContainerOpeningStateEvaluatorAdapter,
    }, { container: request.container });
  }

  execute(): Promise<RemoteContainerOpeningProcessState> {
    return this.run(() => this.currentState);
  }
}
