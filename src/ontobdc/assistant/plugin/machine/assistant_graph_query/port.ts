import type { GraphQueryEmbedder } from '@/ontobdc/assistant/adapter/graph-query-link';
import type { OperatorPhrases } from '@/ontobdc/assistant/adapter/graph-query-operators';
import type {
  AssistantGraphQueryResult,
  GraphQueryRows,
  OntologyIndex,
} from '@/ontobdc/assistant/domain/model/graph-query-turn';
import type { MachineContext, ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of a graph-query turn of the assistant. */
export type AssistantGraphQueryProcessStatePort = ProcessStatePort;

/** Says which state a graph-query turn is already in. */
export type AssistantGraphQueryStateEvaluatorPort = StateEvaluatorPort<AssistantGraphQueryProcessStatePort>;

export interface AssistantGraphQueryStateTransitionHandlerPort extends StateTransitionHandlerPort<AssistantGraphQueryProcessStatePort> {
  /** Walks the statechart to its final state and returns what the graph-query turn knows. */
  execute(): Promise<AssistantGraphQueryResult>;
}

/** The keys of what a graph-query turn of the assistant is asked with. */
export class AssistantGraphQueryRequestPort {
  static readonly TEXT_KEY = 'text';
  static readonly LANGUAGE_KEY = 'language';
}

/** Loads the ontology index of the graphs that are loaded. */
export type GraphQueryIndexPort = {
  load(): Promise<OntologyIndex>;
};

/** Runs a validated SPARQL SELECT against the graphs that are loaded. */
export type GraphQueryExecutePort = {
  run(sparql: string): Promise<GraphQueryRows>;
};

/** The ports one graph-query turn reads the world through. Tests inject fixtures; production uses the adapters. */
export type AssistantGraphQueryPorts = {
  index: GraphQueryIndexPort;
  execute: GraphQueryExecutePort;
  embedder: GraphQueryEmbedder;
  minimumScore: number;
  shown: number;
  operators: (language: string) => OperatorPhrases;
};

/** What one graph-query turn works on: its id in the ETL, what it was asked with, and the ports it reads. */
export type AssistantGraphQueryContext = MachineContext & {
  ports?: AssistantGraphQueryPorts;
};
