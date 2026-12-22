import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { conversationOf, dependenciesOf } from '@/ontobdc/tool/adapter/turn-context';
import { offeredBy, rankerFor } from '@/ontobdc/tool/adapter/tool-choice';

/** Ranks the tools by how close the message is to their descriptions and the other ways they are said. */
export class ToolsChosenByDescriptionCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.tool.plugin.capability.transformation.target.tools_chosen_by_description',
    description: 'Rank the tools by the closeness of the message to their descriptions and phrasings.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const turn = conversationOf(context);
    const { embed, settings } = dependenciesOf(context);
    const ranker = await rankerFor(turn.tools, () => turn.tools.flatMap((tool) =>
      [tool.description, ...tool.phrasings].map((text) => ({ tool: tool.name, text }))), embed);
    turn.scores = await ranker.rank(turn.message, embed);
    turn.offered = offeredBy(turn.scores, turn.tools, settings.offered);
  }
}
