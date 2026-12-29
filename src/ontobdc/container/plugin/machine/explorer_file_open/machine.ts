import source from './standard_explorer_file_open.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { ExplorerFileOpenRequest, ExplorerFileOpenStateEvaluatorPort, ExplorerFileOpenStateTransitionHandlerPort } from './port';
import { ExplorerFileOpenProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class ExplorerFileOpenStateEvaluatorAdapter extends StateEvaluatorAdapter<ExplorerFileOpenProcessState> implements ExplorerFileOpenStateEvaluatorPort {}

/** Drives explorer_file_open. */
export class ExplorerFileOpenStateTransitionHandler extends StateTransitionHandlerAdapter<ExplorerFileOpenProcessState> implements ExplorerFileOpenStateTransitionHandlerPort {
  static readonly NAME = 'explorer_file_open';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.container.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'ExplorerFileOpenProcessStatePort';
  static readonly FINAL_STATE = ExplorerFileOpenProcessState.FILE_OPENING_STRATEGY_FOUND;

  constructor(request: ExplorerFileOpenRequest) {
    super({
      name: ExplorerFileOpenStateTransitionHandler.NAME,
      capabilityIdPrefix: ExplorerFileOpenStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: ExplorerFileOpenStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: ExplorerFileOpenProcessState,
      capabilities: capabilityImports,
      evaluator: ExplorerFileOpenStateEvaluatorAdapter,
    }, { item: request.item, original: request.original ? 'true' : undefined });
  }

  execute(): Promise<ExplorerFileOpenProcessState> {
    return this.run(() => this.currentState);
  }
}
