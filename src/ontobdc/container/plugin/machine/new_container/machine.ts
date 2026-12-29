import source from './standard_new_container.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import { StorageRoot } from '@/ontobdc/shared/adapter/storage-root';
import type { NewContainerRequest, NewContainerStateEvaluatorPort, NewContainerStateTransitionHandlerPort } from './port';
import { NewContainerProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class NewContainerStateEvaluatorAdapter extends StateEvaluatorAdapter<NewContainerProcessState> implements NewContainerStateEvaluatorPort {}

/** Drives new_container. */
export class NewContainerStateTransitionHandler extends StateTransitionHandlerAdapter<NewContainerProcessState> implements NewContainerStateTransitionHandlerPort {
  static readonly NAME = 'new_container';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.container.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'NewContainerProcessStatePort';
  static readonly FINAL_STATE = NewContainerProcessState.WORKSPACE_CONTAINER_HEALTHY;

  private root: FileSystemDirectoryHandle | undefined;
  private folder: string | undefined;

  constructor(request: NewContainerRequest) {
    super({
      name: NewContainerStateTransitionHandler.NAME,
      capabilityIdPrefix: NewContainerStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: NewContainerStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: NewContainerProcessState,
      capabilities: capabilityImports,
      evaluator: NewContainerStateEvaluatorAdapter,
    }, { name: request.name.trim() });
  }

  execute(): Promise<NewContainerProcessState> {
    return this.run(() => this.currentState, () => {
      const storage = new StorageRoot({ etl: this.context.etl, requestId: this.context.requestId, machine: NewContainerStateTransitionHandler.NAME });
      this.root = storage.folder();
      this.folder = storage.createdFolder();
    });
  }

  rootFolder(): FileSystemDirectoryHandle | undefined {
    return this.root;
  }

  containerFolderName(): string | undefined {
    return this.folder;
  }
}
