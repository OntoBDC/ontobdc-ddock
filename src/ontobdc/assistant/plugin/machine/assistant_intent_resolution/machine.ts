import source from './standard_assistant_intent_resolution.yaml?raw';
import { bindIntentResolutionPorts, currentIntentResolutionPorts, releaseIntentResolutionPorts } from '@/ontobdc/assistant/adapter/intent-ports';
import type {
  AssistantIntentDecision,
  AssistantIntentResolutionResult,
  AssistantIntentScore,
  AssistantIntentTurn,
} from '@/ontobdc/assistant/domain/model/intent-turn';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { MachineContext } from '@/ontobdc/shared/domain/model/worker';
import type {
  AssistantIntentResolutionContext,
  AssistantIntentResolutionStateEvaluatorPort,
  AssistantIntentResolutionStateTransitionHandlerPort,
} from './port';
import { AssistantIntentResolutionProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

const receivedOf = (context: MachineContext): AssistantIntentTurn | undefined => context.etl.read(
  AssistantIntentResolutionStateTransitionHandler.NAME, context.requestId, AssistantIntentResolutionProcessState.PROMPT_RECEIVED.name,
)?.result as AssistantIntentTurn | undefined;

const scoredOf = (context: MachineContext): AssistantIntentScore | undefined => context.etl.read(
  AssistantIntentResolutionStateTransitionHandler.NAME, context.requestId, AssistantIntentResolutionProcessState.CANDIDATES_SCORED.name,
)?.result as AssistantIntentScore | undefined;

const resolvedOf = (context: MachineContext): AssistantIntentDecision | undefined => context.etl.read(
  AssistantIntentResolutionStateTransitionHandler.NAME, context.requestId, AssistantIntentResolutionProcessState.COMMANDS_RESOLVED.name,
)?.result as AssistantIntentDecision | undefined;

class AssistantIntentResolutionStateEvaluatorAdapter extends StateEvaluatorAdapter<AssistantIntentResolutionProcessState> implements AssistantIntentResolutionStateEvaluatorPort {}

/** Drives an intent resolution of the assistant. */
export class AssistantIntentResolutionStateTransitionHandler extends StateTransitionHandlerAdapter<AssistantIntentResolutionProcessState> implements AssistantIntentResolutionStateTransitionHandlerPort {
  static readonly NAME = 'assistant_intent_resolution';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.assistant.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'AssistantIntentResolutionProcessStatePort';

  /**
   * After scoring, only the path the score says is open: resolve when a command reached the minimum, unmatched when none did.
   * After resolving, execute when one complete line is sure, suggestions when buttons remain, unmatched when none does.
   */
  override canTransitTo(toState: AssistantIntentResolutionProcessState): boolean | Promise<boolean> {
    if (this.currentState === AssistantIntentResolutionProcessState.CANDIDATES_SCORED) {
      const scored = scoredOf(this.context);
      if (!scored) throw new Error('The candidates were scored without leaving a result.');
      if (toState === AssistantIntentResolutionProcessState.COMMANDS_RESOLVED) return scored.matched && this.currentState !== toState;
      if (toState === AssistantIntentResolutionProcessState.INTENT_UNMATCHED) return !scored.matched && this.currentState !== toState;
    }
    if (this.currentState === AssistantIntentResolutionProcessState.COMMANDS_RESOLVED) {
      const resolved = resolvedOf(this.context);
      if (!resolved) throw new Error('The commands were resolved without leaving a result.');
      if (toState === AssistantIntentResolutionProcessState.INTENT_EXECUTED) return resolved.execute !== null && this.currentState !== toState;
      if (toState === AssistantIntentResolutionProcessState.SUGGESTIONS_SHOWN) return resolved.execute === null && resolved.suggestions.length > 0 && this.currentState !== toState;
      if (toState === AssistantIntentResolutionProcessState.INTENT_UNMATCHED) return resolved.execute === null && resolved.suggestions.length === 0 && this.currentState !== toState;
    }
    return super.canTransitTo(toState);
  }

  constructor(context: AssistantIntentResolutionContext) {
    super({
      name: AssistantIntentResolutionStateTransitionHandler.NAME,
      capabilityIdPrefix: AssistantIntentResolutionStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: AssistantIntentResolutionStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: AssistantIntentResolutionProcessState,
      capabilities: capabilityImports,
      evaluator: AssistantIntentResolutionStateEvaluatorAdapter,
    }, context.parameters, context.requestId, context.etl);
    bindIntentResolutionPorts(context.requestId, context.ports ?? currentIntentResolutionPorts());
  }

  execute(): Promise<AssistantIntentResolutionResult> {
    if (!this.context.requestId.trim()) throw new Error('The intent resolution of the assistant has no requestId.');
    return this.run(() => {
      const received = receivedOf(this.context);
      if (!received) throw new Error('The intent resolution of the assistant ended without the prompt.');
      if (this.currentState === AssistantIntentResolutionProcessState.INTENT_EXECUTED) {
        const resolved = resolvedOf(this.context);
        if (!resolved?.execute) throw new Error('The intent resolution of the assistant ended without the command to run.');
        return { ...received, matched: true, executed: true, suggestions: [] };
      }
      if (this.currentState === AssistantIntentResolutionProcessState.SUGGESTIONS_SHOWN) {
        const resolved = resolvedOf(this.context);
        if (!resolved) throw new Error('The intent resolution of the assistant ended without the suggestions.');
        return { ...received, matched: true, executed: false, suggestions: resolved.suggestions };
      }
      if (this.currentState === AssistantIntentResolutionProcessState.INTENT_UNMATCHED) {
        return { ...received, matched: false, executed: false, suggestions: [] };
      }
      throw new Error('The intent resolution of the assistant ended without a final state.');
    }).finally(() => {
      releaseIntentResolutionPorts(this.context.requestId);
    });
  }
}
