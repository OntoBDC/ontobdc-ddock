import { containerWordWritten } from '@/ontobdc/assistant/adapter/container-word';
import { asksForKind } from '@/ontobdc/assistant/adapter/kind-names';
import { bestOptionsPortsOf } from '@/ontobdc/assistant/adapter/options-ports';
import type { AssistantOptionsCandidates, AssistantOptionsTurn } from '@/ontobdc/assistant/domain/model/options-turn';
import type { InterpretationUtterance } from '@/ontobdc/assistant/domain/model/phrase-turn';
import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';

/** Loads the CLI catalog and the usage ontology, and writes in the names of the container, of the entities and of the kinds. */
export class OptionsCandidatesPreparedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.assistant.plugin.capability.transformation.target.options_candidates_prepared',
    description: 'Load the catalog commands and the utterances of the language, and write in the names of the container, of the entities and of the kinds.',
  };

  async isSatisfied(context: CapabilityContext): Promise<boolean> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    return context.etl.read(context.machine, context.requestId, context.state) !== undefined;
  }

  async execute(context: CapabilityContext): Promise<void> {
    if (!context.machine) throw new Error('The context of the capability carries no machine.');
    const received = context.etl.read(context.machine, context.requestId, 'options_received');
    const turn = received?.result as AssistantOptionsTurn | undefined;
    if (!turn?.text || !turn.language) throw new Error('The best options of the assistant have no received prompt.');

    const ports = bestOptionsPortsOf(context.requestId);
    const commands = await ports.catalog.load();
    if (commands.length === 0) throw new Error('The catalog of commands is empty: there is nothing to rank the prompt against.');
    for (const command of commands) {
      if (!command.id?.trim()) throw new Error('A catalog command has no id.');
      if (!command.description?.trim()) throw new Error(`The catalog command ${command.id} has no description.`);
      if (!command.commandLine?.trim()) throw new Error(`The catalog command ${command.id} has no command line.`);
    }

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

    const prepared: AssistantOptionsCandidates = {
      commands,
      utterances: interpretations,
      greetings,
      interpretations,
      made,
    };
    context.etl.write(context.machine, context.requestId, context.state, {
      phase: 'done',
      entity: { language: turn.language, commands: commands.length, kindWays: kindWays as InterpretationUtterance[] },
      result: prepared,
    });
  }
}
