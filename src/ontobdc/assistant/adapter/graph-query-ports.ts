import { embed } from '@/ontobdc/assistant/adapter/intent-matcher';
import type { OperatorPhrases } from '@/ontobdc/assistant/adapter/graph-query-operators';
import type { AssistantGraphQueryPorts } from '@/ontobdc/assistant/plugin/machine/assistant_graph_query/port';
import { runGraphQuery } from '@/ontobdc/shared/adapter/command';
import { Config } from '@/ontobdc/shared/adapter/config';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { parentDirectoryOf } from '@/ontobdc/shared/adapter/container-source';
import { Runtime } from '@/ontobdc/shared/adapter/runtime';
import type { GraphQueryRows, OntologyIndex } from '@/ontobdc/assistant/domain/model/graph-query-turn';
import type { PythonMount } from '@/ontobdc/shared/domain/model/python-command';

const SOURCE = 'assistant_graph_query';

const mountOf = (): PythonMount | null => {
  const opened = ContainerRepository.getInstance().get();
  if (opened?.root && opened.location) return { path: parentDirectoryOf(opened.location), handle: opened.root, cwd: opened.location };
  if (opened?.folder) return { path: `/storage/${opened.folder.name}`, handle: opened.folder };
  return null;
};

const phrasesOf = (language: string): OperatorPhrases => ({
  count: Config.strings(`assistant.graphQuery.operators.count.${language}`),
  negation: Config.strings(`assistant.graphQuery.operators.negation.${language}`),
  greater: Config.strings(`assistant.graphQuery.operators.greater.${language}`),
  less: Config.strings(`assistant.graphQuery.operators.less.${language}`),
  greaterOrEqual: Config.strings(`assistant.graphQuery.operators.greaterOrEqual.${language}`),
  lessOrEqual: Config.strings(`assistant.graphQuery.operators.lessOrEqual.${language}`),
  orderAsc: Config.strings(`assistant.graphQuery.operators.orderAsc.${language}`),
  orderDesc: Config.strings(`assistant.graphQuery.operators.orderDesc.${language}`),
  recent: Config.strings(`assistant.graphQuery.operators.recent.${language}`),
  limit: Config.strings(`assistant.graphQuery.operators.limit.${language}`),
});

/** The ports of the running application: the ontology of the open container, and the e5 model already used to match commands. */
export function productionGraphQueryPorts(): AssistantGraphQueryPorts {
  return {
    index: {
      async load(): Promise<OntologyIndex> {
        if (Runtime.isServer()) return { terms: [], edges: [], containerOpen: false };
        const mount = mountOf();
        if (!mount) return { terms: [], edges: [], containerOpen: false };
        return runGraphQuery(SOURCE, mount, 'index') as Promise<OntologyIndex>;
      },
    },
    execute: {
      async run(sparql: string): Promise<GraphQueryRows> {
        const mount = mountOf();
        if (!mount) throw new Error('The graph query has no open container to run against.');
        return runGraphQuery(SOURCE, mount, 'sparql', sparql) as Promise<GraphQueryRows>;
      },
    },
    embedder: { embed },
    minimumScore: Config.number('assistant.graphQuery.minimumScore'),
    shown: Config.number('assistant.graphQuery.shown'),
    operators: phrasesOf,
  };
}

const bound = new Map<string, AssistantGraphQueryPorts>();
let fallback: AssistantGraphQueryPorts | undefined;

/** The ports a run uses when the handler was given none: the ones a test set, or the production ones. */
export function currentGraphQueryPorts(): AssistantGraphQueryPorts {
  return fallback ?? productionGraphQueryPorts();
}

/** The ports of this run: the ones the handler bound, or the ones a test set, or the production ones. */
export function graphQueryPortsOf(requestId: string): AssistantGraphQueryPorts {
  return bound.get(requestId) ?? currentGraphQueryPorts();
}

/** Keeps the ports of one run, so the capabilities of that run read them. */
export function bindGraphQueryPorts(requestId: string, ports: AssistantGraphQueryPorts): void {
  bound.set(requestId, ports);
}

/** Forgets the ports of one run. */
export function releaseGraphQueryPorts(requestId: string): void {
  bound.delete(requestId);
}

/**
 * Lets a unit test set the ports every run uses when the handler was given none.
 * The running application never calls this.
 */
export function setGraphQueryPorts(ports: AssistantGraphQueryPorts | undefined): void {
  fallback = ports;
}
