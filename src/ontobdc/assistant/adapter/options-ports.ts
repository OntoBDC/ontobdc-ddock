import { productionIntentResolutionPorts } from '@/ontobdc/assistant/adapter/intent-ports';
import { productionPhraseResolutionPorts } from '@/ontobdc/assistant/adapter/phrase-ports';
import type { AssistantBestOptionsPorts } from '@/ontobdc/assistant/plugin/machine/assistant_best_options/port';
import { Config } from '@/ontobdc/shared/adapter/config';

/** The ports of the running application: the same catalogs, rankers and embeddings the previous machines already keep. */
export function productionBestOptionsPorts(): AssistantBestOptionsPorts {
  const intent = productionIntentResolutionPorts();
  const phrase = productionPhraseResolutionPorts();
  return {
    catalog: intent.catalog,
    commandScorer: intent.scorer,
    utterances: phrase.utterances,
    entityNames: phrase.entityNames,
    kindNames: phrase.kindNames,
    phraseScorer: phrase.scorer,
    context: phrase.context,
    minimumScore: Config.number('assistant.options.minimumScore'),
    offered: Config.number('assistant.options.offered'),
  };
}

const bound = new Map<string, AssistantBestOptionsPorts>();
let fallback: AssistantBestOptionsPorts | undefined;

/** The ports a run uses when the handler was given none: the ones a test set, or the production ones. */
export function currentBestOptionsPorts(): AssistantBestOptionsPorts {
  return fallback ?? productionBestOptionsPorts();
}

/** The ports of this run: the ones the handler bound, or the ones a test set, or the production ones. */
export function bestOptionsPortsOf(requestId: string): AssistantBestOptionsPorts {
  return bound.get(requestId) ?? currentBestOptionsPorts();
}

/** Keeps the ports of one run, so the capabilities of that run read them. */
export function bindBestOptionsPorts(requestId: string, ports: AssistantBestOptionsPorts): void {
  bound.set(requestId, ports);
}

/** Forgets the ports of one run. */
export function releaseBestOptionsPorts(requestId: string): void {
  bound.delete(requestId);
}

/**
 * Lets a unit test set the ports every run uses when the handler was given none.
 * The running application never calls this.
 */
export function setBestOptionsPorts(ports: AssistantBestOptionsPorts | undefined): void {
  fallback = ports;
}
