import type {
  AssistantPhraseResolutionResult,
  GreetingUtterance,
  InterpretationUtterance,
  PhraseCatalog,
  PhraseChoice,
  PhraseReading,
} from '@/ontobdc/assistant/domain/model/phrase-turn';
import type { MachineContext, ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of a phrase resolution of the assistant. */
export type AssistantPhraseResolutionProcessStatePort = ProcessStatePort;

/** Says which state a phrase resolution is already in. */
export type AssistantPhraseResolutionStateEvaluatorPort = StateEvaluatorPort<AssistantPhraseResolutionProcessStatePort>;

export interface AssistantPhraseResolutionStateTransitionHandlerPort extends StateTransitionHandlerPort<AssistantPhraseResolutionProcessStatePort> {
  /** Walks the statechart to its final state and returns what the phrase resolution knows. */
  execute(): Promise<AssistantPhraseResolutionResult>;
}

/** The keys of what a phrase resolution of the assistant is asked with. */
export class AssistantPhraseResolutionRequestPort {
  static readonly TEXT_KEY = 'text';
  static readonly LANGUAGE_KEY = 'language';
}

/** Loads the usage ontology of a language: the ways of asking for a command, and the ways of greeting. */
export type PhraseUtterancePort = {
  load(language: string): Promise<PhraseCatalog>;
};

/** Writes the names of the entities of the dictionary into the utterances that ask for one. */
export type PhraseEntityNamePort = {
  expand(utterances: InterpretationUtterance[], language: string): Promise<InterpretationUtterance[]>;
};

/** Writes the names of the kinds the prompt carries into the utterances that ask for one. */
export type PhraseKindNamePort = {
  listed(): boolean;
  expand(
    ways: InterpretationUtterance[],
    language: string,
    message: string,
    formed: (text: string) => string,
  ): Promise<InterpretationUtterance[]>;
};

/** Scores a prompt against the utterances and the greetings of a language. */
export type PhraseScorerPort = {
  match(
    text: string,
    language: string,
    utterances: InterpretationUtterance[],
    greetings: GreetingUtterance[],
    admits: (item: InterpretationUtterance) => boolean,
    made: InterpretationUtterance[],
  ): Promise<PhraseReading>;
};

/** What the application already knows, to fill the parameters of a command line. */
export type PhraseContextPort = {
  activeEntityId(): string | null;
  comments(): Promise<PhraseChoice[]>;
  entityTypes(): PhraseChoice[];
  annotationTypes(): Promise<PhraseChoice[]>;
  containerOpen(): boolean;
  needsContainer(commandLine: string): boolean;
};

/** The ports one phrase resolution reads the world through. Tests inject fixtures; production uses the adapters. */
export type AssistantPhraseResolutionPorts = {
  utterances: PhraseUtterancePort;
  entityNames: PhraseEntityNamePort;
  kindNames: PhraseKindNamePort;
  scorer: PhraseScorerPort;
  context: PhraseContextPort;
  minimumScore: number;
  autoExecuteScore: number;
};

/** What one phrase resolution works on: its id in the ETL, what it was asked with, and the ports it reads. */
export type AssistantPhraseResolutionContext = MachineContext & {
  ports?: AssistantPhraseResolutionPorts;
};
