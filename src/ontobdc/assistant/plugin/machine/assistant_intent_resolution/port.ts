import type {
  AssistantIntentResolutionResult,
  CommandCandidate,
  CommandMatch,
} from '@/ontobdc/assistant/domain/model/intent-turn';
import type { MachineContext, ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of an intent resolution of the assistant. */
export type AssistantIntentResolutionProcessStatePort = ProcessStatePort;

/** Says which state an intent resolution is already in. */
export type AssistantIntentResolutionStateEvaluatorPort = StateEvaluatorPort<AssistantIntentResolutionProcessStatePort>;

export interface AssistantIntentResolutionStateTransitionHandlerPort extends StateTransitionHandlerPort<AssistantIntentResolutionProcessStatePort> {
  /** Walks the statechart to its final state and returns what the intent resolution knows. */
  execute(): Promise<AssistantIntentResolutionResult>;
}

/** The keys of what an intent resolution of the assistant is asked with. */
export class AssistantIntentResolutionRequestPort {
  static readonly TEXT_KEY = 'text';
  static readonly LANGUAGE_KEY = 'language';
}

/** Loads the CLI command catalog the prompt is scored against. */
export type IntentCatalogPort = {
  load(): Promise<CommandCandidate[]>;
};

/** Scores a prompt against the descriptions of the catalog commands. */
export type IntentScorerPort = {
  rank(text: string, language: string, commands: CommandCandidate[]): Promise<CommandMatch[]>;
};

/** The ports one intent resolution reads the world through. Tests inject fixtures; production uses the adapters. */
export type AssistantIntentResolutionPorts = {
  catalog: IntentCatalogPort;
  scorer: IntentScorerPort;
  minimumScore: number;
  autoExecuteScore: number;
};

/** What one intent resolution works on: its id in the ETL, what it was asked with, and the ports it reads. */
export type AssistantIntentResolutionContext = MachineContext & {
  ports?: AssistantIntentResolutionPorts;
};
