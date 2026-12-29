import source from './standard_assistant_best_options.yaml?raw';
import { bindBestOptionsPorts, currentBestOptionsPorts, releaseBestOptionsPorts } from '@/ontobdc/assistant/adapter/options-ports';
import type {
  AssistantBestOptionsResult,
  AssistantOptionsDecision,
  AssistantOptionsScore,
  AssistantOptionsTurn,
} from '@/ontobdc/assistant/domain/model/options-turn';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { MachineContext } from '@/ontobdc/shared/domain/model/worker';
import type {
  AssistantBestOptionsContext,
  AssistantBestOptionsStateEvaluatorPort,
  AssistantBestOptionsStateTransitionHandlerPort,
} from './port';
import { AssistantBestOptionsProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

const receivedOf = (context: MachineContext): AssistantOptionsTurn | undefined => context.etl.read(
  AssistantBestOptionsStateTransitionHandler.NAME, context.requestId, AssistantBestOptionsProcessState.OPTIONS_RECEIVED.name,
)?.result as AssistantOptionsTurn | undefined;

const scoredOf = (context: MachineContext): AssistantOptionsScore | undefined => context.etl.read(
  AssistantBestOptionsStateTransitionHandler.NAME, context.requestId, AssistantBestOptionsProcessState.OPTIONS_CANDIDATES_SCORED.name,
)?.result as AssistantOptionsScore | undefined;

const resolvedOf = (context: MachineContext): AssistantOptionsDecision | undefined => context.etl.read(
  AssistantBestOptionsStateTransitionHandler.NAME, context.requestId, AssistantBestOptionsProcessState.OPTIONS_PARAMETERS_RESOLVED.name,
)?.result as AssistantOptionsDecision | undefined;

class AssistantBestOptionsStateEvaluatorAdapter extends StateEvaluatorAdapter<AssistantBestOptionsProcessState> implements AssistantBestOptionsStateEvaluatorPort {}

/** Drives a best-options turn of the assistant. */
export class AssistantBestOptionsStateTransitionHandler extends StateTransitionHandlerAdapter<AssistantBestOptionsProcessState> implements AssistantBestOptionsStateTransitionHandlerPort {
  static readonly NAME = 'assistant_best_options';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.assistant.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'AssistantBestOptionsProcessStatePort';

  /**
   * After scoring, only the path the score says is open: parameters when something matched, unmatched when nothing did.
   * After the parameters, show the buttons that remain, or unmatched when none does. This machine never runs a line.
   */
  override canTransitTo(toState: AssistantBestOptionsProcessState): boolean | Promise<boolean> {
    if (this.currentState === AssistantBestOptionsProcessState.OPTIONS_CANDIDATES_SCORED) {
      const scored = scoredOf(this.context);
      if (!scored) throw new Error('The options candidates were scored without leaving a result.');
      if (toState === AssistantBestOptionsProcessState.OPTIONS_PARAMETERS_RESOLVED) return scored.matched && this.currentState !== toState;
      if (toState === AssistantBestOptionsProcessState.OPTIONS_UNMATCHED) return !scored.matched && this.currentState !== toState;
    }
    if (this.currentState === AssistantBestOptionsProcessState.OPTIONS_PARAMETERS_RESOLVED) {
      const resolved = resolvedOf(this.context);
      if (!resolved) throw new Error('The options parameters were resolved without leaving a result.');
      if (toState === AssistantBestOptionsProcessState.OPTIONS_SHOWN) return resolved.suggestions.length > 0 && this.currentState !== toState;
      if (toState === AssistantBestOptionsProcessState.OPTIONS_UNMATCHED) return resolved.suggestions.length === 0 && this.currentState !== toState;
    }
    return super.canTransitTo(toState);
  }

  constructor(context: AssistantBestOptionsContext) {
    super({
      name: AssistantBestOptionsStateTransitionHandler.NAME,
      capabilityIdPrefix: AssistantBestOptionsStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: AssistantBestOptionsStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: AssistantBestOptionsProcessState,
      capabilities: capabilityImports,
      evaluator: AssistantBestOptionsStateEvaluatorAdapter,
    }, context.parameters, context.requestId, context.etl);
    bindBestOptionsPorts(context.requestId, context.ports ?? currentBestOptionsPorts());
  }

  execute(): Promise<AssistantBestOptionsResult> {
    if (!this.context.requestId.trim()) throw new Error('The best options of the assistant have no requestId.');
    return this.run(() => {
      const received = receivedOf(this.context);
      if (!received) throw new Error('The best options of the assistant ended without the prompt.');
      if (this.currentState === AssistantBestOptionsProcessState.OPTIONS_SHOWN) {
        const resolved = resolvedOf(this.context);
        if (!resolved) throw new Error('The best options of the assistant ended without the suggestions.');
        return { ...received, matched: true, suggestions: resolved.suggestions };
      }
      if (this.currentState === AssistantBestOptionsProcessState.OPTIONS_UNMATCHED) {
        return { ...received, matched: false, suggestions: [] };
      }
      throw new Error('The best options of the assistant ended without a final state.');
    }).finally(() => {
      releaseBestOptionsPorts(this.context.requestId);
    });
  }
}
