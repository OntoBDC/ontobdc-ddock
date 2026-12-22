import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { conversationOf, dependenciesOf } from '@/ontobdc/tool/adapter/turn-context';
import { offeredBy, rankerFor } from '@/ontobdc/tool/adapter/tool-choice';
import { mergeRankings } from '@/ontobdc/tool/adapter/tool-ranker';

/** A way of asking has places for values (`{title}`): the words around them are what says what is asked. */
const withoutPlaces = (utterance: string): string => utterance.replace(/\{[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Ranks the tools again with the ways of asking for them that the usage ontology has, which says what the descriptions did not, and keeps,
 * for each tool, the closer of the two. Only the tools that name interpretations of the ontology can be helped by it.
 */
export class ToolsChosenByOntologyCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.tool.plugin.capability.transformation.target.tools_chosen_by_ontology',
    description: 'Rank the tools by the closeness of the message to the ways of asking for them in the usage ontology, and keep the closer of the two rankings.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const turn = conversationOf(context);
    const { embed, settings, loadUtterances } = dependenciesOf(context);
    const utterances = await loadUtterances(turn.language);
    const interpretations = new Map<string, string>();
    for (const tool of turn.tools) for (const name of tool.interpretations) interpretations.set(name, tool.name);
    const entries = utterances
      .filter((item) => interpretations.has(item.interpretation))
      .map((item) => ({ tool: interpretations.get(item.interpretation) as string, text: withoutPlaces(item.utterance) }))
      .filter((entry) => entry.text !== '');
    if (entries.length === 0) throw new Error('The usage ontology has no way of asking for any of the tools.');

    const ranker = await rankerFor(utterances, () => entries, embed);
    turn.scores = mergeRankings(turn.scores, await ranker.rank(turn.message, embed));
    turn.offered = offeredBy(turn.scores, turn.tools, settings.offered);
  }
}
