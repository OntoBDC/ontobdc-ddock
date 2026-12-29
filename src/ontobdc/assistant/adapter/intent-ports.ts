import { commandLineOf } from '@/ontobdc/assistant/adapter/command-line-of';
import { CommandRanker } from '@/ontobdc/assistant/adapter/command-ranker';
import type { CommandCandidate } from '@/ontobdc/assistant/domain/model/intent-turn';
import type {
  AssistantIntentResolutionPorts,
  IntentCatalogPort,
  IntentScorerPort,
} from '@/ontobdc/assistant/plugin/machine/assistant_intent_resolution/port';
import { loadCommandCatalog } from '@/ontobdc/shared/adapter/command-catalog';
import { Config } from '@/ontobdc/shared/adapter/config';

const catalogs = new Map<string, Promise<CommandCandidate[]>>();
const rankers = new Map<string, Promise<CommandRanker>>();

const candidateOf = (entry: Awaited<ReturnType<typeof loadCommandCatalog>>[number]): CommandCandidate => {
  if (!entry.description?.trim()) throw new Error(`The catalog command ${entry.id} has no description.`);
  return { id: entry.id, description: entry.description, commandLine: commandLineOf(entry) };
};

const productionCatalog: IntentCatalogPort = {
  load() {
    const known = catalogs.get('cli');
    if (known) return known;
    const request = loadCommandCatalog().then((entries) => {
      if (entries.length === 0) throw new Error('The catalog of commands is empty: there is nothing to rank the prompt against.');
      return entries.map(candidateOf);
    });
    catalogs.set('cli', request);
    request.catch(() => { if (catalogs.get('cli') === request) catalogs.delete('cli'); });
    return request;
  },
};

const rankerKey = (commands: CommandCandidate[]): string =>
  commands.map((item) => `${item.id}\t${item.description}`).join('\n');

const productionScorer: IntentScorerPort = {
  async rank(text, _language, commands) {
    const key = rankerKey(commands);
    let pending = rankers.get(key);
    if (!pending) {
      pending = CommandRanker.create(commands);
      rankers.set(key, pending);
      pending.catch(() => { if (rankers.get(key) === pending) rankers.delete(key); });
    }
    return (await pending).rank(text);
  },
};

/** The ports of the running application: the CLI catalog, the language model, and the scores of the config. */
export function productionIntentResolutionPorts(): AssistantIntentResolutionPorts {
  return {
    catalog: productionCatalog,
    scorer: productionScorer,
    minimumScore: Config.number('assistant.intent.minimumScore'),
    autoExecuteScore: Config.number('assistant.intent.autoExecuteScore'),
  };
}

const bound = new Map<string, AssistantIntentResolutionPorts>();
let fallback: AssistantIntentResolutionPorts | undefined;

/** The ports a run uses when the handler was given none: the ones a test set, or the production ones. */
export function currentIntentResolutionPorts(): AssistantIntentResolutionPorts {
  return fallback ?? productionIntentResolutionPorts();
}

/** The ports of this run: the ones the handler bound, or the ones a test set, or the production ones. */
export function intentResolutionPortsOf(requestId: string): AssistantIntentResolutionPorts {
  return bound.get(requestId) ?? currentIntentResolutionPorts();
}

/** Keeps the ports of one run, so the capabilities of that run read them. */
export function bindIntentResolutionPorts(requestId: string, ports: AssistantIntentResolutionPorts): void {
  bound.set(requestId, ports);
}

/** Forgets the ports of one run. */
export function releaseIntentResolutionPorts(requestId: string): void {
  bound.delete(requestId);
}

/**
 * Lets a unit test set the ports every run uses when the handler was given none.
 * The running application never calls this.
 */
export function setIntentResolutionPorts(ports: AssistantIntentResolutionPorts | undefined): void {
  fallback = ports;
}
