import { containerWordWritten } from '@/ontobdc/assistant/adapter/container-word';
import { asksForKind } from '@/ontobdc/assistant/adapter/kind-names';
import { phraseResolutionPortsOf } from '@/ontobdc/assistant/adapter/phrase-ports';
import type { AssistantPhraseCandidates, AssistantPhraseTurn, InterpretationUtterance } from '@/ontobdc/assistant/domain/model/phrase-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Loads the usage ontology of the language and writes in the names of the container, of the entities and of the kinds. */
export class PhraseCandidatesPreparedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.phrase_candidates_prepared',
    description: 'Load the utterances and greetings of the language, and write in the names of the container, of the entities and of the kinds.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'phrase_received');
    const turn = received?.result as AssistantPhraseTurn | undefined;
    if (!turn?.text || !turn.language) throw new Error('The phrase resolution of the assistant has no received prompt.');

    const ports = phraseResolutionPortsOf(context.requestId);
    const catalog = await ports.utterances.load(turn.language);
    if (catalog.utterances.length === 0) throw new Error('There is no way of asking for an interpretation: there is nothing to match a message with.');
    if (catalog.greetings.length === 0) throw new Error('There is no way of greeting: a greeting cannot be told from a command.');

    const named = containerWordWritten(turn.language);
    const kindWays = ports.kindNames.listed() ? catalog.utterances.filter(asksForKind) : [];
    const expanded = await ports.entityNames.expand(catalog.utterances.filter((item) => !asksForKind(item)), turn.language);
    const interpretations = expanded.map((item) => ({
      ...item,
      utterance: item.requires === undefined ? named(item.utterance) : item.utterance,
      label: named(item.label),
    }));
    const greetings = catalog.greetings.map((item) => ({ ...item, utterance: named(item.utterance) }));
    const made = await ports.kindNames.expand(kindWays, turn.language, turn.text, named);

    const prepared: AssistantPhraseCandidates = {
      utterances: interpretations,
      greetings,
      interpretations,
      made,
    };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { language: turn.language, kindWays: kindWays as InterpretationUtterance[] },
      result: prepared,
    });
  }
}
