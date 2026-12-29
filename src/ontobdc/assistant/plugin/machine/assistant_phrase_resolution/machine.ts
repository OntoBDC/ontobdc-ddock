import source from './standard_assistant_phrase_resolution.yaml?raw';
import { bindPhraseResolutionPorts, currentPhraseResolutionPorts, releasePhraseResolutionPorts } from '@/ontobdc/assistant/adapter/phrase-ports';
import type {
  AssistantPhraseDecision,
  AssistantPhraseResolutionResult,
  AssistantPhraseScore,
  AssistantPhraseTurn,
} from '@/ontobdc/assistant/domain/model/phrase-turn';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { MachineContext } from '@/ontobdc/shared/domain/model/worker';
import type {
  AssistantPhraseResolutionContext,
  AssistantPhraseResolutionStateEvaluatorPort,
  AssistantPhraseResolutionStateTransitionHandlerPort,
} from './port';
import { AssistantPhraseResolutionProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

const receivedOf = (context: MachineContext): AssistantPhraseTurn | undefined => context.etl.read(
  AssistantPhraseResolutionStateTransitionHandler.NAME, context.requestId, AssistantPhraseResolutionProcessState.PHRASE_RECEIVED.name,
)?.result as AssistantPhraseTurn | undefined;

const scoredOf = (context: MachineContext): AssistantPhraseScore | undefined => context.etl.read(
  AssistantPhraseResolutionStateTransitionHandler.NAME, context.requestId, AssistantPhraseResolutionProcessState.PHRASE_CANDIDATES_SCORED.name,
)?.result as AssistantPhraseScore | undefined;

const resolvedOf = (context: MachineContext): AssistantPhraseDecision | undefined => context.etl.read(
  AssistantPhraseResolutionStateTransitionHandler.NAME, context.requestId, AssistantPhraseResolutionProcessState.PHRASE_PARAMETERS_RESOLVED.name,
)?.result as AssistantPhraseDecision | undefined;

class AssistantPhraseResolutionStateEvaluatorAdapter extends StateEvaluatorAdapter<AssistantPhraseResolutionProcessState> implements AssistantPhraseResolutionStateEvaluatorPort {}

/** Drives a phrase resolution of the assistant. */
export class AssistantPhraseResolutionStateTransitionHandler extends StateTransitionHandlerAdapter<AssistantPhraseResolutionProcessState> implements AssistantPhraseResolutionStateTransitionHandlerPort {
  static readonly NAME = 'assistant_phrase_resolution';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.assistant.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'AssistantPhraseResolutionProcessStatePort';

  /**
   * After scoring, only the path the score says is open: parameters when something matched, unmatched when nothing did.
   * After the parameters, execute when one complete line is sure, suggestions when buttons remain, unmatched when none does.
   */
  override canTransitTo(toState: AssistantPhraseResolutionProcessState): boolean | Promise<boolean> {
    if (this.currentState === AssistantPhraseResolutionProcessState.PHRASE_CANDIDATES_SCORED) {
      const scored = scoredOf(this.context);
      if (!scored) throw new Error('The phrase candidates were scored without leaving a result.');
      if (toState === AssistantPhraseResolutionProcessState.PHRASE_PARAMETERS_RESOLVED) return scored.matched && this.currentState !== toState;
      if (toState === AssistantPhraseResolutionProcessState.PHRASE_UNMATCHED) return !scored.matched && this.currentState !== toState;
    }
    if (this.currentState === AssistantPhraseResolutionProcessState.PHRASE_PARAMETERS_RESOLVED) {
      const resolved = resolvedOf(this.context);
      if (!resolved) throw new Error('The phrase parameters were resolved without leaving a result.');
      if (toState === AssistantPhraseResolutionProcessState.PHRASE_EXECUTED) return resolved.execute !== null && this.currentState !== toState;
      if (toState === AssistantPhraseResolutionProcessState.PHRASE_SUGGESTIONS_SHOWN) return resolved.execute === null && resolved.suggestions.length > 0 && this.currentState !== toState;
      if (toState === AssistantPhraseResolutionProcessState.PHRASE_UNMATCHED) return resolved.execute === null && resolved.suggestions.length === 0 && this.currentState !== toState;
    }
    return super.canTransitTo(toState);
  }

  constructor(context: AssistantPhraseResolutionContext) {
    super({
      name: AssistantPhraseResolutionStateTransitionHandler.NAME,
      capabilityIdPrefix: AssistantPhraseResolutionStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: AssistantPhraseResolutionStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: AssistantPhraseResolutionProcessState,
      capabilities: capabilityImports,
      evaluator: AssistantPhraseResolutionStateEvaluatorAdapter,
    }, context.parameters, context.requestId, context.etl);
    bindPhraseResolutionPorts(context.requestId, context.ports ?? currentPhraseResolutionPorts());
  }

  execute(): Promise<AssistantPhraseResolutionResult> {
    if (!this.context.requestId.trim()) throw new Error('The phrase resolution of the assistant has no requestId.');
    return this.run(() => {
      const received = receivedOf(this.context);
      if (!received) throw new Error('The phrase resolution of the assistant ended without the prompt.');
      if (this.currentState === AssistantPhraseResolutionProcessState.PHRASE_EXECUTED) {
        const resolved = resolvedOf(this.context);
        if (!resolved?.execute) throw new Error('The phrase resolution of the assistant ended without the command to run.');
        return { ...received, matched: true, greeting: resolved.greeting, executed: true, suggestions: [] };
      }
      if (this.currentState === AssistantPhraseResolutionProcessState.PHRASE_SUGGESTIONS_SHOWN) {
        const resolved = resolvedOf(this.context);
        if (!resolved) throw new Error('The phrase resolution of the assistant ended without the suggestions.');
        return { ...received, matched: true, greeting: resolved.greeting, executed: false, suggestions: resolved.suggestions };
      }
      if (this.currentState === AssistantPhraseResolutionProcessState.PHRASE_UNMATCHED) {
        return { ...received, matched: false, greeting: false, executed: false, suggestions: [] };
      }
      throw new Error('The phrase resolution of the assistant ended without a final state.');
    }).finally(() => {
      releasePhraseResolutionPorts(this.context.requestId);
    });
  }
}
