import source from './standard_open_container.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import { StorageRoot } from '@/ontobdc/shared/adapter/storage-root';
import type { OpenContainerStateEvaluatorPort, OpenContainerStateTransitionHandlerPort } from './port';
import { OpenContainerProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class OpenContainerStateEvaluatorAdapter extends StateEvaluatorAdapter<OpenContainerProcessState> implements OpenContainerStateEvaluatorPort {}

/** Drives open_container. */
export class OpenContainerStateTransitionHandler extends StateTransitionHandlerAdapter<OpenContainerProcessState> implements OpenContainerStateTransitionHandlerPort {
  static readonly NAME = 'open_container';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.container.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'OpenContainerProcessStatePort';
  static readonly FINAL_STATE = OpenContainerProcessState.WORKSPACE_CONTAINER_HEALTHY;

  private container: FileSystemDirectoryHandle | undefined;

  constructor() {
    super({
      name: OpenContainerStateTransitionHandler.NAME,
      capabilityIdPrefix: OpenContainerStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: OpenContainerStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: OpenContainerProcessState,
      capabilities: capabilityImports,
      evaluator: OpenContainerStateEvaluatorAdapter,
    }, {});
  }

  execute(): Promise<OpenContainerProcessState> {
    return this.run(() => this.currentState, () => {
      this.container = new StorageRoot({ etl: this.context.etl, requestId: this.context.requestId, machine: OpenContainerStateTransitionHandler.NAME }).containerFolder();
    });
  }

  containerFolder(): FileSystemDirectoryHandle | undefined {
    return this.container;
  }
}
