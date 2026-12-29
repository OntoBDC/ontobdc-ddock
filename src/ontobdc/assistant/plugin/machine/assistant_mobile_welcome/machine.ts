import source from './standard_assistant_mobile_welcome.yaml?raw';
import { bindMobileWelcomePorts, currentMobileWelcomePorts, releaseMobileWelcomePorts } from '@/ontobdc/assistant/adapter/mobile-welcome-ports';
import type { AssistantMobileWelcomeFound, AssistantMobileWelcomeResult, AssistantMobileWelcomeTurn } from '@/ontobdc/assistant/domain/model/mobile-welcome';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import type { MachineContext } from '@/ontobdc/shared/domain/model/worker';
import type {
  AssistantMobileWelcomeContext,
  AssistantMobileWelcomeStateEvaluatorPort,
  AssistantMobileWelcomeStateTransitionHandlerPort,
} from './port';
import { AssistantMobileWelcomeProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

const receivedOf = (context: MachineContext): AssistantMobileWelcomeTurn | undefined => context.etl.read(
  AssistantMobileWelcomeStateTransitionHandler.NAME, context.requestId, AssistantMobileWelcomeProcessState.WELCOME_RECEIVED.name,
)?.result as AssistantMobileWelcomeTurn | undefined;

const foundOf = (context: MachineContext): AssistantMobileWelcomeFound | undefined => context.etl.read(
  AssistantMobileWelcomeStateTransitionHandler.NAME, context.requestId, AssistantMobileWelcomeProcessState.WELCOME_FOUND.name,
)?.result as AssistantMobileWelcomeFound | undefined;

class AssistantMobileWelcomeStateEvaluatorAdapter extends StateEvaluatorAdapter<AssistantMobileWelcomeProcessState> implements AssistantMobileWelcomeStateEvaluatorPort {}

/** Drives the welcome of the assistant on the mobile layout. */
export class AssistantMobileWelcomeStateTransitionHandler extends StateTransitionHandlerAdapter<AssistantMobileWelcomeProcessState> implements AssistantMobileWelcomeStateTransitionHandlerPort {
  static readonly NAME = 'assistant_mobile_welcome';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.assistant.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'AssistantMobileWelcomeProcessStatePort';

  constructor(context: AssistantMobileWelcomeContext) {
    super({
      name: AssistantMobileWelcomeStateTransitionHandler.NAME,
      capabilityIdPrefix: AssistantMobileWelcomeStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: AssistantMobileWelcomeStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: AssistantMobileWelcomeProcessState,
      capabilities: capabilityImports,
      evaluator: AssistantMobileWelcomeStateEvaluatorAdapter,
    }, context.parameters, context.requestId, context.etl);
    bindMobileWelcomePorts(context.requestId, context.ports ?? currentMobileWelcomePorts());
  }

  execute(): Promise<AssistantMobileWelcomeResult> {
    if (!this.context.requestId.trim()) throw new Error('The mobile welcome of the assistant has no requestId.');
    return this.run(() => {
      const received = receivedOf(this.context);
      if (!received) throw new Error('The mobile welcome of the assistant ended without the layout.');
      const found = foundOf(this.context);
      if (!found) throw new Error('The mobile welcome of the assistant ended without the messages of the ontology.');
      if (this.currentState !== AssistantMobileWelcomeProcessState.WELCOME_SHOWN) {
        throw new Error('The mobile welcome of the assistant ended without a final state.');
      }
      return { ...received, messages: found.messages };
    }).finally(() => {
      releaseMobileWelcomePorts(this.context.requestId);
    });
  }
}
