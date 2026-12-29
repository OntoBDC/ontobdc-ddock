import type { AssistantMobileWelcomeResult } from '@/ontobdc/assistant/domain/model/mobile-welcome';
import type { FeatureMessage } from '@/ontobdc/shared/domain/model/python-command';
import type { MachineContext, ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of a mobile welcome of the assistant. */
export type AssistantMobileWelcomeProcessStatePort = ProcessStatePort;

/** Says which state a mobile welcome is already in. */
export type AssistantMobileWelcomeStateEvaluatorPort = StateEvaluatorPort<AssistantMobileWelcomeProcessStatePort>;

export interface AssistantMobileWelcomeStateTransitionHandlerPort extends StateTransitionHandlerPort<AssistantMobileWelcomeProcessStatePort> {
  /** Walks the statechart to its final state and returns what the mobile welcome knows. */
  execute(): Promise<AssistantMobileWelcomeResult>;
}

/** The keys of what a mobile welcome of the assistant is asked with. */
export class AssistantMobileWelcomeRequestPort {
  static readonly LANGUAGE_KEY = 'language';
}

/** Whether the application is laid out for a phone. */
export type WelcomeLayoutPort = {
  mobile(): boolean;
};

/** Loads the messages of the feature ontology for the welcome of the mobile layout. */
export type WelcomeOntologyPort = {
  load(language: string, parameters: Record<string, string>): Promise<FeatureMessage[] | null>;
};

/** The language of the screen, and the word the brand uses to welcome the person. */
export type WelcomeLocalePort = {
  language(): string;
  applicationWelcome(language: string): string;
};

/** Shows and hides the loading spinner of the assistant while the mobile welcome is on its way. */
export type WelcomePresentationPort = {
  loadingStarted(): void;
  loadingFinished(): void;
};

/** The ports one mobile welcome reads the world through. Tests inject fixtures; production uses the adapters. */
export type AssistantMobileWelcomePorts = {
  layout: WelcomeLayoutPort;
  ontology: WelcomeOntologyPort;
  locale: WelcomeLocalePort;
  presentation: WelcomePresentationPort;
};

/** What one mobile welcome works on: its id in the ETL, what it was asked with, and the ports it reads. */
export type AssistantMobileWelcomeContext = MachineContext & {
  ports?: AssistantMobileWelcomePorts;
};
