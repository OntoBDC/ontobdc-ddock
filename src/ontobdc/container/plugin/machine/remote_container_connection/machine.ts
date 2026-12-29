import source from './standard_remote_container_connection.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { RemoteContainerConnectionRequest, RemoteContainerConnectionStateEvaluatorPort, RemoteContainerConnectionStateTransitionHandlerPort } from './port';
import { RemoteContainerConnectionProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class RemoteContainerConnectionStateEvaluatorAdapter extends StateEvaluatorAdapter<RemoteContainerConnectionProcessState> implements RemoteContainerConnectionStateEvaluatorPort {}

/** Drives remote_container_connection. */
export class RemoteContainerConnectionStateTransitionHandler extends StateTransitionHandlerAdapter<RemoteContainerConnectionProcessState> implements RemoteContainerConnectionStateTransitionHandlerPort {
  static readonly NAME = 'remote_container_connection';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.container.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'RemoteContainerConnectionProcessStatePort';
  static readonly FINAL_STATE = RemoteContainerConnectionProcessState.REMOTE_CONTAINER_INSPECTED;

  private answer: unknown;

  constructor(request: RemoteContainerConnectionRequest) {
    super({
      name: RemoteContainerConnectionStateTransitionHandler.NAME,
      capabilityIdPrefix: RemoteContainerConnectionStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: RemoteContainerConnectionStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: RemoteContainerConnectionProcessState,
      capabilities: capabilityImports,
      evaluator: RemoteContainerConnectionStateEvaluatorAdapter,
    }, { container: request.container });
  }

  execute(): Promise<RemoteContainerConnectionProcessState> {
    return this.run(() => this.currentState, () => {
      const inspected = this.context.etl.read(
        RemoteContainerConnectionStateTransitionHandler.NAME, this.context.requestId,
        RemoteContainerConnectionProcessState.REMOTE_CONTAINER_INSPECTED.name,
      );
      this.answer = (inspected?.result as { answer?: unknown } | undefined)?.answer;
    });
  }

  inspection(): unknown {
    return this.answer;
  }
}
