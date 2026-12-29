import type { CommandCandidate, CommandMatch } from '@/ontobdc/assistant/domain/model/intent-turn';
import type { AssistantBestOptionsResult } from '@/ontobdc/assistant/domain/model/options-turn';
import type {
  GreetingUtterance,
  InterpretationUtterance,
  PhraseCatalog,
  PhraseChoice,
  PhraseReading,
} from '@/ontobdc/assistant/domain/model/phrase-turn';
import type { MachineContext, ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of a best-options turn of the assistant. */
export type AssistantBestOptionsProcessStatePort = ProcessStatePort;

/** Says which state a best-options turn is already in. */
export type AssistantBestOptionsStateEvaluatorPort = StateEvaluatorPort<AssistantBestOptionsProcessStatePort>;

export interface AssistantBestOptionsStateTransitionHandlerPort extends StateTransitionHandlerPort<AssistantBestOptionsProcessStatePort> {
  /** Walks the statechart to its final state and returns what the best-options turn knows. */
  execute(): Promise<AssistantBestOptionsResult>;
}

/** The keys of what a best-options turn of the assistant is asked with. */
export class AssistantBestOptionsRequestPort {
  static readonly TEXT_KEY = 'text';
  static readonly LANGUAGE_KEY = 'language';
}

/** Loads the CLI command catalog the prompt is scored against. */
export type OptionsCatalogPort = {
  load(): Promise<CommandCandidate[]>;
};

/** Scores a prompt against the descriptions of the catalog commands. */
export type OptionsCommandScorerPort = {
  rank(text: string, language: string, commands: CommandCandidate[]): Promise<CommandMatch[]>;
};

/** Loads the usage ontology of a language: the ways of asking for a command, and the ways of greeting. */
export type OptionsUtterancePort = {
  load(language: string): Promise<PhraseCatalog>;
};

/** Writes the names of the entities of the dictionary into the utterances that ask for one. */
export type OptionsEntityNamePort = {
  expand(utterances: InterpretationUtterance[], language: string): Promise<InterpretationUtterance[]>;
};

/** Writes the names of the kinds the prompt carries into the utterances that ask for one. */
export type OptionsKindNamePort = {
  listed(): boolean;
  expand(
    ways: InterpretationUtterance[],
    language: string,
    message: string,
    formed: (text: string) => string,
  ): Promise<InterpretationUtterance[]>;
};

/** Scores a prompt against the utterances and the greetings of a language. */
export type OptionsPhraseScorerPort = {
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
export type OptionsContextPort = {
  activeEntityId(): string | null;
  comments(): Promise<PhraseChoice[]>;
  entityTypes(): PhraseChoice[];
  annotationTypes(): Promise<PhraseChoice[]>;
  containerOpen(): boolean;
  needsContainer(commandLine: string): boolean;
};

/** The ports one best-options turn reads the world through. Tests inject fixtures; production uses the adapters. */
export type AssistantBestOptionsPorts = {
  catalog: OptionsCatalogPort;
  commandScorer: OptionsCommandScorerPort;
  utterances: OptionsUtterancePort;
  entityNames: OptionsEntityNamePort;
  kindNames: OptionsKindNamePort;
  phraseScorer: OptionsPhraseScorerPort;
  context: OptionsContextPort;
  minimumScore: number;
  offered: number;
};

/** What one best-options turn works on: its id in the ETL, what it was asked with, and the ports it reads. */
export type AssistantBestOptionsContext = MachineContext & {
  ports?: AssistantBestOptionsPorts;
};
